/** What a block or a text in a drawing means: "BED_160", "Waschtisch", "WM". */

export type PieceKind =
  | "armchair"
  | "bar_stool"
  | "bathtub"
  | "bed"
  | "bidet"
  | "boiler"
  | "cabinet"
  | "car"
  | "chair"
  | "coffee_table"
  | "counter"
  | "desk"
  | "dishwasher"
  | "dresser"
  | "dryer"
  | "fireplace"
  | "freezer"
  | "fridge"
  | "nightstand"
  | "piano"
  | "plant"
  | "radiator"
  | "rug"
  | "shelf"
  | "shower"
  | "sink"
  | "sofa"
  | "stairs"
  | "stove"
  | "table"
  | "toilet"
  | "tree"
  | "tv"
  | "wardrobe"
  | "washbasin"
  | "washing_machine"
  | "water_heater";

/**
 * Parts of names, without accents. Checked in this order, because "Nachttisch" is not a table
 * and "Kühlschrank" is not a wardrobe. Words with a `=` have to stand alone.
 */
const WORDS: readonly (readonly [PieceKind, string])[] = [
  [
    "dishwasher",
    "dishwash geschirrspul geschirrspuel spulmasch spuelmasch lavevaisselle lavavaj lavastovig vaatwas zmywark diskmaskin mycka =dw =gsp",
  ],
  [
    "dryer",
    "tumble dryer trockner sechelinge secadora asciugat wasdroger suszark torktumlare susicka",
  ],
  [
    "washing_machine",
    "washingmach washmach clotheswash washer waschmasch lavelinge lavadora lavatrice wasmachine wasautomaat pralka tvattmaskin pracka =wm",
  ],
  [
    "water_heater",
    "waterheater hotwatertank warmwasser chauffeeau calentador scaldabagno warmtapwater podgrzewacz bojler varmvatten =hwt",
  ],
  [
    "boiler",
    "heizkessel gastherme heiztherme chaudiere caldaia cvketel =boiler =boilers =caldera =kociol =piec",
  ],
  [
    "washbasin",
    "washbasin washbowl washhand handwash =basin lavabo lavatory waschbecken waschtisch lavamanos wastafel umywalk tvattstall handfat umyvadl",
  ],
  [
    "toilet",
    "toilet watercloset klosett inodoro retrete kibel sedes =wc =tualeta =toalet =toaleta",
  ],
  ["bidet", "bidet"],
  ["bathtub", "bathtub badewann baignoire banera vasca ligbad =wanna =badkar =tub =bath =vana"],
  ["shower", "shower dusche duschwanne douche ducha doccia prysznic brodzik sprch =dusch"],
  [
    "fridge",
    "fridge refriger kuhlschrank kuehlschrank =frigo nevera frigorif koelkast lodowk kylskap lednic",
  ],
  ["freezer", "freezer gefrier congelat vriezer zamrazark mrazak =frys"],
  [
    "stove",
    "stove cooktop cooker kochfeld cuisiniere vitroceramica fornelli pianocottura kookplaat kuchenka plytagrzewcza sporak backofen piekarnik =hob =herd =range =oven =cocina =forno =horno",
  ],
  [
    "sink",
    "spulbecken spuelbecken fregadero lavello gootsteen zlewozmyw =sink =spule =spuele =evier =zlew =drez",
  ],
  ["nightstand", "nightstand bedside nachttisch nachtkast chevet comodino szafkanocna nocnistolek"],
  [
    "coffee_table",
    "coffeetable couchtisch tablebasse tavolino salontafel stolikkawow soffbord konferencnistolek",
  ],
  ["desk", "desk schreibtisch escritorio scrivania biurko skrivbord psacistul =bureau"],
  ["bar_stool", "barstool barhocker barkruk hokerbar"],
  ["armchair", "armchair sessel fauteuil poltron sillon butaca fotel fatolj"],
  ["sofa", "sofa couch settee loveseat canape divan kanapa soffa pohovk"],
  ["chair", "chair stuhl chaise =silla sedia =stoel krzesl zidle =stool hocker tabouret taboret"],
  ["dresser", "dresser kommode commode cassettier ladekast komoda"],
  [
    "wardrobe",
    "wardrobe kleiderschrank armoire armario armadio garderob kledingkast =szafa =closet",
  ],
  [
    "shelf",
    "bookcase bookshel shelving regal etagere estanter libreria boekenkast bokhylla =shelf =shelves",
  ],
  ["cabinet", "cupboard cabinet sideboard buffet credenza aparador schrank =szafka"],
  ["counter", "worktop countertop arbeitsplatte encimera werkblad blatkuch pracovnideska"],
  [
    "bed",
    "doublebed singlebed kingsize bunkbed doppelbett einzelbett ehebett kinderbett etagenbett boxspring lozko letto =bed =beds =bett =lit =cama =postel =sang",
  ],
  ["table", "table tisch tavolo =mesa =tafel =stol =bord"],
  ["piano", "piano klavier fortepian pianino =flugel =fluegel"],
  ["fireplace", "fireplace cheminee chimenea kominek =kamin =krb =haard"],
  ["radiator", "radiator heizkorper heizkoerper grzejnik radiateur radiador termosifon"],
  ["tv", "television fernseh televis telewiz =tv"],
  ["rug", "teppich alfombra tappeto vloerkleed dywan koberec =rug =carpet =tapis"],
  ["plant", "plant pflanze pianta roslina"],
  ["tree", "=tree =trees =baum =arbre =arbol =albero =drzewo"],
  ["car", "=car =cars =pkw =auto voiture samochod =coche =macchina"],
  ["stairs", "stair trepp escal schod =trap =scala"],
];

const plain = (name: string): string =>
  name
    // "DoubleBed" is two words.
    .replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/ł/g, "l")
    .replace(/ø/g, "o")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");

/**
 * What a name can mean, the most likely first. "Table with 4 chairs" is both, and the size
 * tells which. Longer words also count inside of others.
 */
export function pieceKinds(name: string): PieceKind[] {
  const words = plain(name)
    .split(/[^\p{L}]+/u)
    .filter(Boolean);
  const joined = words.join("");
  const says = (word: string): boolean =>
    word.startsWith("=") ? words.includes(word.slice(1)) : joined.includes(word);
  const kinds = WORDS.flatMap(([kind, list]) => (list.split(" ").some(says) ? [kind] : []));
  // A table in Polish, a chair in Swedish.
  return words.includes("stol") ? ["chair", ...kinds] : kinds;
}

export const pieceKind = (name: string): PieceKind | null => pieceKinds(name)[0] ?? null;

/** Usual letters in the box of a machine. Only there, because "F" can mean anything. */
const SHORT_WORDS: readonly (readonly [PieceKind, string])[] = [
  ["dishwasher", "dw dwr gsp spm sp lv zm dm vw"],
  ["dryer", "d dr dry cd td tr wt wtr sl"],
  ["washing_machine", "w wa wm cw wash ll pr tm wsh"],
  ["fridge", "f fr frg r ref refr rf ks kg k lod"],
  ["freezer", "fz frz fzr frzr gs tk cong"],
  ["stove", "ov oven rng ran hob ct ckt bo kf"],
  ["boiler", "b blr boil ch th"],
  ["water_heater", "wh hwh hw hwt hwc wwb ww"],
];
const SHORT = new Map(
  SHORT_WORDS.flatMap(([kind, list]) => list.split(" ").map((word) => [word, kind] as const)),
);

/** What is written in a box that is as large as a machine. */
export const machineKind = (text: string): PieceKind | null =>
  SHORT.get(plain(text).replace(/[^a-z]/g, "")) ?? pieceKind(text);

export type RoomUse = "bath" | "bedroom" | "kitchen" | "office";

/** What people do in a room with this name. */
const USES: readonly (readonly [RoomUse, RegExp])[] = [
  [
    "bath",
    /bath|shower|toilet|badezimmer|badkamer|badrum|bagno|dusch|douche|lazienk|koupel|aseo|\b(bad|bano|wc)\b/,
  ],
  ["kitchen", /kitchen|kuche|kueche|cuisine|cocina|cucina|keuken|kuchni|kuchyn|\bkok\b/],
  [
    "bedroom",
    /bed ?room|schlaf|kinderzimmer|gastezimmer|chambre|dormitor|habitacion|camera|slaapkamer|sypialni|loznice|sovrum|soverom|nursery|guest ?room/,
  ],
  [
    "office",
    /office|study|arbeitszimmer|bureau|despacho|gabinet|pracovna|kontor|arbetsrum|\b(buro|buero|studio)\b/,
  ],
];

export function roomUse(name: string): RoomUse | null {
  const words = plain(name);
  return USES.find(([, pattern]) => pattern.test(words))?.[0] ?? null;
}

/** Smallest and largest sizes, in metres: the short side, then the long side. */
type Range = readonly [short: number, long: number];

interface Choice {
  readonly type: string;
  readonly from: Range;
  readonly to: Range;
}
const choice = (type: string, from: Range, to: Range): Choice => ({ type, from, to });

/** The first one that fits by size. Nothing fits: the block is something else. */
const TYPES: Readonly<Record<PieceKind, readonly Choice[]>> = {
  armchair: [choice("armchair", [0.5, 0.5], [1.2, 1.3])],
  bar_stool: [choice("bar_stool", [0.25, 0.25], [0.6, 0.6])],
  bathtub: [
    choice("corner_tub", [1.1, 1.1], [1.9, 1.7]),
    choice("bathtub", [0.55, 1.1], [1.1, 2.2]),
  ],
  bed: [
    choice("baby_cot", [0.5, 0.9], [0.85, 1.5]),
    choice("single_bed", [0.7, 1.6], [1.25, 2.4]),
    choice("double_bed", [1.25, 1.7], [1.86, 2.5]),
    choice("king_bed", [1.86, 1.86], [2.6, 2.7]),
  ],
  bidet: [choice("bidet", [0.25, 0.35], [0.5, 0.75])],
  boiler: [choice("boiler", [0.25, 0.3], [0.9, 1])],
  cabinet: [
    choice("bookshelf", [0.18, 0.4], [0.34, 4]),
    choice("sideboard", [0.34, 0.5], [0.54, 3]),
    choice("wardrobe", [0.54, 0.5], [0.85, 5]),
  ],
  car: [choice("car", [1.4, 3], [2.4, 5.6])],
  chair: [choice("chair", [0.3, 0.3], [0.8, 0.85])],
  coffee_table: [choice("coffee_table", [0.35, 0.4], [1.2, 1.8])],
  counter: [choice("kitchen_counter", [0.3, 0.3], [1, 6])],
  desk: [choice("desk", [0.4, 0.6], [1.1, 2.6])],
  dishwasher: [choice("dishwasher", [0.4, 0.4], [0.75, 0.75])],
  dresser: [choice("dresser", [0.3, 0.5], [0.7, 2.2])],
  dryer: [choice("tumble_dryer", [0.45, 0.45], [0.8, 0.8])],
  fireplace: [choice("fireplace", [0.2, 0.5], [1.2, 2.6])],
  freezer: [choice("fridge", [0.45, 0.45], [0.8, 0.8]), choice("freezer", [0.45, 0.7], [0.9, 1.9])],
  fridge: [
    choice("fridge", [0.45, 0.45], [0.8, 0.8]),
    choice("fridge_double", [0.55, 0.75], [1, 1.3]),
  ],
  nightstand: [choice("nightstand", [0.25, 0.25], [0.7, 0.8])],
  piano: [choice("piano", [0.4, 1.1], [0.85, 1.7]), choice("grand_piano", [1.2, 1.3], [2, 3])],
  plant: [choice("plant", [0.15, 0.15], [1.4, 1.4])],
  radiator: [choice("radiator", [0.03, 0.3], [0.3, 4])],
  rug: [choice("rug", [0.4, 0.5], [6, 8])],
  shelf: [choice("bookshelf", [0.15, 0.4], [0.7, 5])],
  shower: [choice("shower", [0.6, 0.6], [1.7, 2])],
  sink: [
    choice("washbasin", [0.2, 0.25], [0.5, 0.75]),
    choice("kitchen_sink", [0.35, 0.4], [0.8, 2]),
  ],
  sofa: [
    choice("two_seater", [0.6, 1.1], [1.15, 1.75]),
    choice("sofa", [0.6, 1.75], [1.15, 3.4]),
    choice("corner_sofa", [1.15, 1.6], [3.5, 4.5]),
  ],
  stairs: [choice("stairs", [0.55, 1.2], [1.5, 6])],
  stove: [choice("stove", [0.35, 0.4], [0.8, 1.2])],
  table: [
    choice("side_table", [0.25, 0.25], [0.6, 0.62]),
    choice("dining_table", [0.5, 0.6], [1.8, 4]),
  ],
  toilet: [choice("toilet", [0.25, 0.4], [0.7, 0.95])],
  tree: [choice("tree", [0.4, 0.4], [12, 12])],
  tv: [choice("tv", [0.03, 0.5], [0.7, 2.6])],
  wardrobe: [choice("wardrobe", [0.35, 0.5], [0.9, 6])],
  washbasin: [
    choice("small_washbasin", [0.18, 0.25], [0.4, 0.48]),
    choice("washbasin", [0.25, 0.4], [0.75, 1.1]),
    choice("double_washbasin", [0.3, 1.1], [0.75, 2.2]),
  ],
  washing_machine: [choice("washing_machine", [0.4, 0.4], [0.8, 0.8])],
  water_heater: [choice("water_heater", [0.3, 0.3], [1, 1])],
};

/** The piece of the catalogue for this kind and size, or null when the size can not be right. */
export function typeFor(kind: PieceKind, a: number, b: number): string | null {
  const [short, long] = [Math.min(a, b), Math.max(a, b)];
  const found = TYPES[kind].find(
    ({ from, to }) =>
      short >= from[0] - 0.02 &&
      long >= from[1] - 0.02 &&
      short <= to[0] + 0.02 &&
      long <= to[1] + 0.02,
  );
  return found?.type ?? null;
}
