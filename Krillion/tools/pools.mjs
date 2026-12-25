// Wikidata pools (CC0): name -> {pattern binding ?item, proper: names are proper nouns (keep capitals)}.
const sub = q => `{ ?item wdt:P279 wd:${q} } UNION { ?item wdt:P31 wd:${q} }`;
const inst = q => `?item wdt:P31 wd:${q}.`;
const taxon = (parent, rank = 'Q7432') => `?item wdt:P105 wd:${rank}; wdt:P171+ wd:${parent}.`;
const city = country => `?item wdt:P31/wdt:P279* wd:Q515; wdt:P17 wd:${country}; wdt:P1082 ?pop. FILTER(?pop > 50000)`;   // real cities only: no tiny communes
const deep = q => `?item wdt:P31/wdt:P279* wd:${q}.`;
const big = (q, n) => `?item wdt:P31 wd:${q}. ?item wikibase:sitelinks ?s0. FILTER(?s0 > ${n})`;
const deepBig = (q, n) => `?item wdt:P31/wdt:P279* wd:${q}. ?item wikibase:sitelinks ?s0. FILTER(?s0 > ${n})`;
const athlete = (occ, sport, n) => `?item wdt:P31 wd:Q5; wdt:P106 wd:${occ}; wdt:P641 wd:${sport}; wikibase:sitelinks ?s0. FILTER(?s0 > ${n})`;
const person = (occ, n) => `?item wdt:P31 wd:Q5; wdt:P106 wd:${occ}; wikibase:sitelinks ?s0. FILTER(?s0 > ${n})`;
export const POOLS = {
  fruit: {p: sub('Q3314483')}, vegetable: {p: sub('Q11004')}, nut: {p: sub('Q11009')}, herb: {p: sub('Q207123')}, spice: {p: sub('Q42527')},
  cheese: {p: sub('Q10943'), proper: true}, pasta: {p: sub('Q178')}, bread: {p: sub('Q7802')}, dessert: {p: sub('Q182940')}, cake: {p: sub('Q13276')}, soup: {p: sub('Q41415')},
  sandwich: {p: sub('Q28803')}, candy: {p: sub('Q185583')}, cereal: {p: sub('Q768267')}, softdrink: {p: sub('Q147538')}, pastry: {p: sub('Q477248')}, biscuit: {p: sub('Q13270')},
  sauce: {p: sub('Q178359')}, meat: {p: sub('Q10990')}, mushroom: {p: sub('Q654236')}, berry: {p: sub('Q13184')},
  dog: {p: inst('Q39367'), proper: true}, cat: {p: inst('Q43577'), proper: true}, bird: {p: taxon('Q5113')}, mammal: {p: taxon('Q7377')}, reptile: {p: taxon('Q10811')},
  insect: {p: taxon('Q1390')}, dinosaur: {p: `?item wdt:P105 wd:Q34740; wdt:P171+ wd:Q430.`}, amphibian: {p: taxon('Q10908')},
  gem: {p: sub('Q83437')}, mineral: {p: inst('Q7946')}, constellation: {p: inst('Q8928'), proper: true}, element: {p: inst('Q11344')}, continent: {p: inst('Q5107'), proper: true},
  ocean: {p: inst('Q9430'), proper: true}, sea: {p: inst('Q165'), proper: true}, river: {p: inst('Q4022'), proper: true}, mountain: {p: inst('Q8502'), proper: true}, island: {p: inst('Q23442'), proper: true},
  nationalpark: {p: inst('Q46169'), proper: true}, dance: {p: sub('Q11639')}, genre: {p: inst('Q188451')}, instrument: {p: sub('Q34379')}, sport: {p: inst('Q349')},
  boardgame: {p: inst('Q131436'), proper: true}, cardgame: {p: inst('Q142714'), proper: true}, toy: {p: sub('Q11422')}, language: {p: inst('Q34770'), proper: true}, currency: {p: inst('Q8142')},
  occupation: {p: inst('Q28640')}, clothing: {p: sub('Q11460')}, shoe: {p: sub('Q22676')}, hat: {p: sub('Q80151')}, textile: {p: sub('Q28823')}, furniture: {p: sub('Q14745')}, vehicle: {p: sub('Q42889')},
  color: {p: inst('Q1075')}, myth: {p: sub('Q2239243'), proper: true}, muscle: {p: inst('Q7365')}, bone: {p: inst('Q265868')},
  country: {p: `?item wdt:P31 wd:Q3624078.`, proper: true},
  countryEurope: {p: `?item wdt:P31 wd:Q3624078; wdt:P30 wd:Q46.`, proper: true}, countryAsia: {p: `?item wdt:P31 wd:Q3624078; wdt:P30 wd:Q48.`, proper: true},
  countryAfrica: {p: `?item wdt:P31 wd:Q3624078; wdt:P30 wd:Q15.`, proper: true}, countrySAmerica: {p: `?item wdt:P31 wd:Q3624078; wdt:P30 wd:Q18.`, proper: true},
  capital: {p: `?c wdt:P31 wd:Q3624078. ?c wdt:P36 ?item.`, proper: true},
  usstate: {p: inst('Q35657'), proper: true}, canprov: {p: inst('Q11828004'), proper: true},
  cityWorld: {p: `?item wdt:P31/wdt:P279* wd:Q515; wdt:P1082 ?pop. FILTER(?pop > 2000000)`, proper: true},
  cityUS: {p: city('Q30'), proper: true}, cityFR: {p: city('Q142'), proper: true}, cityIT: {p: city('Q38'), proper: true}, cityJP: {p: city('Q17'), proper: true},
  cityGB: {p: city('Q145'), proper: true}, cityDE: {p: city('Q183'), proper: true}, cityES: {p: city('Q29'), proper: true}, cityMX: {p: city('Q96'), proper: true},
  cityCA: {p: city('Q16'), proper: true}, cityAU: {p: city('Q408'), proper: true}, cityBR: {p: city('Q155'), proper: true}, cityIN: {p: city('Q668'), proper: true}, cityCN: {p: city('Q148'), proper: true},

  // ---- depth pools (all Wikidata, CC0). Ranked by sitelink count; the n in big/deepBig/person is a sitelink floor that keeps the query fast and the answers well known.
  film: {p: big('Q11424', 40), proper: true}, tvshow: {p: big('Q5398426', 30), proper: true}, novel: {p: big('Q8261', 30), proper: true}, videogame: {p: big('Q7889', 30), proper: true},
  band: {p: big('Q215380', 40), proper: true}, magazine: {p: big('Q41298', 30), proper: true},
  singer: {p: person('Q177220', 70), proper: true, human: true}, actor: {p: person('Q33999', 80), proper: true, human: true}, director: {p: person('Q2526255', 70), proper: true, human: true},
  painter: {p: person('Q1028181', 70), proper: true, human: true}, scientist: {p: person('Q901', 70), proper: true, human: true}, writer: {p: person('Q36180', 100), proper: true, human: true},
  rapper: {p: person('Q2252262', 40), proper: true, human: true}, comedian: {p: person('Q245068', 45), proper: true, human: true}, footballer: {p: athlete('Q937857', 'Q2736', 80), proper: true, human: true},
  basketballer: {p: athlete('Q3665646', 'Q5372', 50), proper: true, human: true}, tennisplayer: {p: athlete('Q10833314', 'Q847', 50), proper: true, human: true}, nflplayer: {p: athlete('Q19204627', 'Q41323', 30), proper: true, human: true},
  baseballer: {p: athlete('Q10871364', 'Q5369', 30), proper: true, human: true}, hockeyplayer: {p: athlete('Q11774891', 'Q41466', 40), proper: true, human: true}, golfer: {p: athlete('Q11303721', 'Q5377', 30), proper: true, human: true},
  racer: {p: person('Q378622', 40), proper: true, human: true}, inventor: {p: person('Q205375', 60), proper: true, human: true}, astronaut: {p: person('Q11631', 30), proper: true, human: true},
  chef: {p: person('Q3499072', 20), proper: true, human: true}, composer: {p: person('Q36834', 90), proper: true, human: true}, mathematician: {p: person('Q170790', 70), proper: true, human: true},
  maleName: {p: big('Q12308941', 8), proper: true}, femaleName: {p: big('Q11879590', 8), proper: true},
  landmark: {p: deepBig('Q570116', 25), proper: true}, skyscraper: {p: big('Q11303', 15), proper: true}, bridge: {p: deepBig('Q12280', 30), proper: true}, museum: {p: deepBig('Q33506', 40), proper: true},
  stadium: {p: deepBig('Q483110', 25), proper: true}, airport: {p: big('Q1248784', 30), proper: true}, university: {p: deepBig('Q3918', 60), proper: true}, lake: {p: big('Q23397', 25), proper: true},
  desert: {p: big('Q8514', 10), proper: true}, volcano: {p: big('Q8072', 18), proper: true}, waterfall: {p: big('Q34038', 15), proper: true}, castle: {p: deepBig('Q23413', 30), proper: true},
  cathedral: {p: deepBig('Q2977', 30), proper: true}, palace: {p: deepBig('Q16560', 30), proper: true}, zoo: {p: big('Q43501', 15), proper: true}, themepark: {p: big('Q194195', 15), proper: true},
  beach: {p: big('Q40080', 10), proper: true}, statue: {p: deepBig('Q179700', 15), proper: true}, artwork: {p: big('Q3305213', 30), proper: true},
  footballclub: {p: big('Q476028', 35), proper: true}, airline: {p: big('Q46970', 15), proper: true}, fastfood: {p: big('Q18509232', 8), proper: true},
  proglang: {p: big('Q9143', 15), proper: true}, os: {p: deepBig('Q9135', 15), proper: true}, website: {p: deepBig('Q35127', 40), proper: true}, console: {p: big('Q8076', 10), proper: true},
  app: {p: deepBig('Q620615', 12), proper: true}, browser: {p: deepBig('Q6368', 10), proper: true},
  animatedchar: {p: deepBig('Q15711870', 15), proper: true}, comicchar: {p: deepBig('Q1114461', 25), proper: true}, superhero: {p: deepBig('Q188784', 20), proper: true},
  gamechar: {p: deepBig('Q1569167', 20), proper: true}, tvchar: {p: deepBig('Q15773317', 20), proper: true},
  holiday: {p: deepBig('Q1445650', 15), proper: true}, festival: {p: deepBig('Q132241', 18), proper: true}, fairytale: {p: deepBig('Q699', 8), proper: true},
  tool: {p: deepBig('Q2578402', 5)}, appliance: {p: deepBig('Q212920', 10)}, utensil: {p: deepBig('Q3773693', 5)}, dish: {p: deepBig('Q746549', 15)}, drink: {p: deepBig('Q40050', 12)},
  discipline: {p: deepBig('Q11862829', 25)}, unit: {p: deepBig('Q47574', 20)}, fish: {p: taxon('Q127282')},
  disaster: {p: deepBig('Q8065', 15)}, cuisine: {p: big('Q1778821', 15), proper: true}, newspaper: {p: big('Q11032', 30), proper: true}, building: {p: deepBig('Q41176', 20)},
};
