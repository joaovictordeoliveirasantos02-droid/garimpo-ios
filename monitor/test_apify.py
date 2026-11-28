import sys,unittest
sys.path.insert(0,'monitor')
from apify_search import normalize,safe_https,normalize_price
class ApifyTests(unittest.TestCase):
 def test_valid_br_price(self):
  w={"name":"SSD NVMe 2TB","query":"SSD NVMe M.2 2280 2TB Kingston Crucial"}
  r=[{"title":"SSD NVMe M.2 2280 2TB Kingston Crucial",
      "price":480.90,"currency":"BRL","store":"Loja Teste",
      "storeUrl":"https://www.kabum.com.br/produto/123","scrapedAt":"2026-11-28T10:00:00Z"}]
  self.assertEqual(normalize(r,w)[0]["price"],480.9)
  self.assertTrue(normalize(r,w)[0]["directStoreUrl"])
  r[0]["title"]="SSD Kingston NV3 2TB M.2 NVMe PCIe"
  self.assertEqual(len(normalize(r,w)),1)
  r[0]["title"]="SSD Kingston NV3 1TB M.2 NVMe PCIe"
  self.assertEqual(normalize(r,w),[])
 def test_reject_wrong_currency_and_name(self):
  w={"name":"SSD NVMe 2TB","query":"SSD NVMe M.2 2280 2TB Kingston Crucial"}
  r=[{"title":"SSD NVMe M.2 2280 2TB Kingston Crucial","price":200,"currency":"USD","storeUrl":"https://www.kabum.com.br/p/2"},
    {"title":"Perfume aleatório","price":300,"currency":"BRL","storeUrl":"https://www.kabum.com.br/p/3"}]
  self.assertEqual(normalize(r,w),[])
 def test_url(self):
  self.assertFalse(safe_https("http://localhost/private"))
  self.assertFalse(safe_https("https://evil.test:8000/"))
  self.assertTrue(safe_https("https://www.mercadolivre.com.br/p/1"))
if __name__=="__main__":unittest.main()
