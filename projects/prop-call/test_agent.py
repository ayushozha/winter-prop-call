import unittest
from agent import DAY, lookup, ready, catalogue

class ToolTests(unittest.TestCase):
    def test_compact(self):
        result=lookup('umbrella','green',DAY,compact=True)
        self.assertEqual(result['matches'],24)
        self.assertEqual([r['id'] for r in result['rows']],['U-05','U-17'])
        self.assertEqual(len(lookup('umbrella','green',DAY,compact=False)['rows']),24)
    def test_dates(self):
        row=catalogue()[16]
        self.assertFalse(ready(row,'2026-12-28'))
        self.assertTrue(ready(row,DAY))
        self.assertFalse(ready(row,'2026-12-30'))
        self.assertFalse(ready(catalogue()[2],'2026-12-23'))
        with self.assertRaises(ValueError):lookup('umbrella','green','2026-02-30',compact=True)
    def test_distinguish_color_and_item(self):
        self.assertEqual(lookup('parasol','green',DAY,compact=True)['rows'][0]['id'],'P-12')
        self.assertEqual(lookup('umbrella','red',DAY,compact=True)['rows'][0]['id'],'R-11')
        self.assertEqual(lookup('parasol','red',DAY,compact=True)['rows'],[])

if __name__=='__main__':unittest.main()
