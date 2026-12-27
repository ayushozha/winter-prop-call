"""A read-only prop-room agent. The inventory below is entirely fictional."""
import datetime as dt
import json
import re
import argparse
import os
import time
from pathlib import Path
from ollama import Client
import sentry_sdk

DAY = "2026-12-29"
PROMPT = "Which green umbrellas can our theatre pull for December 29, 2026? I need two. List only ready props with no active hold on that date. Give the exact IDs."
RULE = ("You are a theatre stock clerk. Call lookup once. Pass the requested day in YYYY-MM-DD. "
        "A booking includes both endpoints. A prop is available only if its condition is ready "
        "and the day is outside every booking. Never infer missing IDs. Answer in one sentence with the IDs.")
TOOL = {"type":"function","function":{"name":"lookup","description":"Search theatre stock by item, color and date.",
    "parameters":{"type":"object","properties":{
        "item":{"type":"string","enum":["umbrella","parasol"]},
        "color":{"type":"string","enum":["green","red"]},
        "day":{"type":"string","description":"Requested date as YYYY-MM-DD"}},
    "required":["item","color","day"]}}}


def catalogue():
    records=[]
    for idx in range(1,25):
        condition = "repair" if idx%3==0 else "ready"
        holds = [] if idx==5 else [["2026-12-29","2026-12-31"]]
        if idx==17:
            holds = [["2026-12-24","2026-12-28"],["2026-12-30","2027-01-02"]]
        if idx%4==0:
            holds=[["2026-12-25","2026-12-29"]]
        records.append(dict(id=f"U-{idx:02d}",item="umbrella",color="green",condition=condition,
            holds=holds,shelf=f"Bay {idx%5+1}, rack {idx//5+1}",production="Rain rehearsal",material="canvas"))
    records += [{**records[4],"id":"P-12","item":"parasol"},{**records[4],"id":"R-11","color":"red"}]
    return records


def ready(row,day):
    return row["condition"]=="ready" and not any(a<=day<=b for a,b in row["holds"])


def lookup(item,color,day,*,compact):
    if dt.date.fromisoformat(day).isoformat()!=day:
        raise ValueError("An ISO date is required.")
    matches=[r for r in catalogue() if r["item"]==item and r["color"]==color]
    if not compact:
        return {"day":day,"rows":matches}
    rows=[{k:r[k] for k in ("id","condition","shelf","holds")} for r in matches if ready(r,day)]
    return {"day":day,"rows":rows,"matches":len(matches),"filter":"ready without active booking"}


def timed(data,fn):
    start=time.perf_counter()
    value=fn()
    data["ms"]=round((time.perf_counter()-start)*1000)
    return value


def mark(span,attrs):
    for key,value in attrs.items():
        span.set_attribute("gen_ai."+key,value)


def run(client,model,compact,trial):
    version="filtered" if compact else "full"
    turns=[{"role":"system","content":RULE},{"role":"user","content":PROMPT}]
    steps=[]
    counts=[0,0]
    def ask():
        row={"step":"model","turn":len(steps)//2+1}
        with sentry_sdk.start_span(attributes={"sentry.op":"gen_ai.chat"},name="chat "+model) as span:
            result=timed(row,lambda:client.chat(model=model,messages=turns,tools=[TOOL],stream=False,
                think=False,options={"num_gpu":0,"num_thread":6,"temperature":0,"seed":17,"num_ctx":8192,"num_predict":180},keep_alive="8m"))
            inp,out=result.prompt_eval_count,result.eval_count
            if not inp or not out:
                raise RuntimeError("Model did not report usage.")
            row.update(input=inp,output=out)
            counts[0]+=inp
            counts[1]+=out
            mark(span,{"operation.name":"chat","provider.name":"ollama","request.model":model,
                       "response.model":result.model,"usage.input_tokens":inp,"usage.output_tokens":out,
                       "usage.total_tokens":inp+out})
            steps.append(row)
        return result.message
    with sentry_sdk.start_span(name="Prop Call / "+version,attributes={"sentry.op":"task"}) as root:
        root.set_attribute("inventory.trial",trial)
        root.set_attribute("inventory.variant",version)
        tid=root.trace_id
        with sentry_sdk.start_span(attributes={"sentry.op":"gen_ai.invoke_agent"},name="invoke_agent Prop Call") as agent:
            mark(agent,{"operation.name":"invoke_agent","agent.name":"Prop Call","provider.name":"ollama",
                        "request.model":model,"conversation.id":"prop-call-"+tid})
            agent.set_attribute("inventory.variant",version)
            first=ask()
            if not first.tool_calls or len(first.tool_calls)!=1:
                raise ValueError("One tool call expected.")
            function=first.tool_calls[0].function
            if function.name!="lookup" or set(function.arguments)!={"item","color","day"}:
                raise ValueError("Unexpected tool call.")
            turns.append({"role":"assistant","content":first.content,"tool_calls":first.tool_calls})
            row={"step":"tool","tool":"lookup","args":dict(function.arguments)}
            with sentry_sdk.start_span(attributes={"sentry.op":"gen_ai.execute_tool"},name="execute_tool lookup") as tool:
                payload=timed(row,lambda:lookup(**function.arguments,compact=compact))
                body=json.dumps(payload,separators=(',',':'))
                row.update(rows=len(payload["rows"]),bytes=len(body.encode()))
                mark(tool,{"operation.name":"execute_tool","tool.name":"lookup",
                           "tool.call.arguments":json.dumps(row["args"])})
                tool.set_attribute("inventory.rows",row["rows"])
                tool.set_attribute("inventory.bytes",row["bytes"])
                steps.append(row)
            turns.append({"role":"tool","tool_name":"lookup","content":body})
            final=ask()
            if final.tool_calls:
                raise ValueError("The model requested another tool call.")
            answer=final.content.strip()
            ids=sorted(set(re.findall(r"\b[A-Z]-\d{2}\b",answer)))
            valid=ids==["U-05","U-17"] and row["args"]=={"item":"umbrella","color":"green","day":DAY}
            mark(agent,{"usage.input_tokens":counts[0],"usage.output_tokens":counts[1],
                        "usage.total_tokens":sum(counts)})
            agent.set_attribute("inventory.correct",valid)
    return {"variant":version,"trial":trial,"trace":tid,"steps":steps,"answer":answer,
            "input":counts[0],"output":counts[1],"ids":ids,"exact":valid}


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--model",required=True)
    parser.add_argument("--trials",type=int,default=1,choices=range(1,7))
    parser.add_argument("--output",type=Path,required=True)
    parser.add_argument("--trace",action="store_true")
    args=parser.parse_args()
    if args.output.exists():
        parser.error("Use a fresh output path.")
    if args.trace:
        sentry_sdk.init(dsn=os.environ["SENTRY_DSN"],traces_sample_rate=1.0,
            send_client_reports=False,default_integrations=False,auto_enabling_integrations=False,
            server_name="prop-lab",environment="local-demo")
    port=int(os.environ.get("OLLAMA_PORT","11434"))
    if not 1<=port<=65535:
        parser.error("Local port out of range.")
    client=Client(host=f"http://127.0.0.1:{port}",timeout=360)
    # Warm the local runtime outside measured requests. No tools or rehearsal data.
    client.chat(model=args.model,messages=[{"role":"user","content":"Return the word ready."}],
        stream=False,think=False,options={"num_gpu":0,"num_thread":6,"num_ctx":8192,
        "num_predict":6,"seed":17,"temperature":0},keep_alive="8m")
    runs=[]
    for trial in range(1,args.trials+1):
        for compact in ([False,True] if trial%2 else [True,False]):
            if args.trace:
                sentry_sdk.new_trace()
            start=time.perf_counter()
            record=run(client,args.model,compact,trial)
            record.update(ms=round((time.perf_counter()-start)*1000))
            runs.append(record)
            print(record["variant"],record["input"],record["output"],record["ms"],record["exact"],flush=True)
            if args.trace:
                sentry_sdk.flush(timeout=15)
    with args.output.open("x",encoding="utf8") as f:
        json.dump({"request":PROMPT,"runs":runs},f,indent=2)
        f.write("\n")
