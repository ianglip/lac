// /api/radicals — the Radicals mode. Mounted from src/worker/index.ts.
//
// The path teaches the 214 Kangxi radicals in usefulness order (how many of
// the app's characters each one files, weighted toward the low TOCFL bands), in
// sets of six. A set is a drill pack: a `radical_card` per radical, then `pick`
// drills — glyph → meaning, meaning → glyph, variant → base form, which radical
// is in this character, which character has this radical, and guessing what an
// unknown character is about from its radical.
//
// Everything below the "pure" marker runs without a database (tests/radicals.test.ts
// feeds it the seed JSON); the routes at the bottom only load rows and mastery.
import { Hono } from "hono";
import type { Exercise, Forms, ItemData, Pack, PickFace, Token } from "../../../shared/schemas";
import { type AppEnv, type Env, ue, type UEnv } from "../env";
import { drillPack, parseData, randomSeed, shuffle } from "../lib";

// ---------- authored tables ----------
// Small, hand-written, and kept to what is certain. Nothing here is etymology:
// origin notes always come from the seed (`etym.hint`, Dong Chinese).

/** Display meaning where the Kangxi table's English name misleads a reader
 *  (頁 is listed as "leaf" — a page — but in characters it means head). */
const MEANING: Record<number, string> = {
  9: "person",
  29: "right hand, again",
  50: "cloth",
  53: "shelter",
  60: "step, road",
  76: "yawn, lack",
  113: "altar, spirit",
  120: "silk thread",
  130: "flesh, meat",
  140: "grass, plants",
  144: "crossroads, go",
  154: "shell, money",
  156: "run, walk",
  159: "cart, vehicle",
  164: "wine jar",
  167: "metal, gold",
  181: "head, page",
};

/** Forms a radical takes in the parts data that the seed's variant list lacks. */
const ALIAS: Record<number, string[]> = {
  61: ["⺗"],
  63: ["户"],
  96: ["𤣩"],
  118: ["⺮"],
  130: ["⺼"],
  163: ["⻏"],
};

/** How a form is shown. Variants outside the Basic Multilingual Plane often
 *  have no glyph on a phone, so they become the CJK Radicals Supplement
 *  equivalent or are dropped; ⺼ is shown the way it is written, 月. */
const SHOW_AS: Record<string, string | null> = {
  "𥫗": "⺮",
  "𧾷": "⻊",
  "𠆢": null,
  "𤣩": "王",
  "⺼": "月",
  "⻏": "阝",
  "⺗": null,
  "户": null,
};

export type Where =
  | "left"
  | "right"
  | "top"
  | "bottom"
  | "surround"
  | "top-left"
  | "bottom-left"
  | "top-right"
  | "top-3"
  | "left-3";

/** Text for a position; RadicalCard draws a diagram for each of these. */
export const WHERE_LABEL: Record<Where, string> = {
  left: "left",
  right: "right",
  top: "top",
  bottom: "bottom",
  surround: "all around",
  "top-left": "top and left",
  "bottom-left": "left and bottom",
  "top-right": "top and right",
  "top-3": "top and both sides",
  "left-3": "open to the right",
};

/** Where a radical usually sits, per form ("" = the base form). Only the
 *  positions that hold for most of its common characters; absent when mixed. */
const POSITION: Record<number, Array<[form: string, where: Where]>> = {
  8: [["", "top"]],
  9: [["亻", "left"], ["", "top"]],
  10: [["", "bottom"]],
  14: [["", "top"]],
  15: [["", "left"]],
  18: [["刂", "right"]],
  19: [["", "right"], ["", "bottom"]],
  20: [["", "top-right"]],
  22: [["", "left-3"]],
  26: [["", "right"]],
  27: [["", "top-left"]],
  30: [["", "left"]],
  31: [["", "surround"]],
  32: [["", "left"], ["", "bottom"]],
  38: [["", "left"]],
  39: [["", "left"], ["", "bottom"]],
  40: [["", "top"]],
  41: [["", "right"], ["", "bottom"]],
  44: [["", "top-left"]],
  50: [["", "left"], ["", "bottom"]],
  53: [["", "top-left"]],
  54: [["", "bottom-left"]],
  55: [["", "bottom"]],
  57: [["", "left"]],
  59: [["", "right"]],
  60: [["", "left"]],
  61: [["忄", "left"], ["", "bottom"]],
  62: [["", "right"]],
  63: [["", "top-left"]],
  64: [["扌", "left"]],
  66: [["攵", "right"]],
  69: [["", "right"]],
  70: [["", "left"]],
  72: [["", "left"], ["", "top"]],
  75: [["", "left"], ["", "bottom"]],
  76: [["", "right"]],
  78: [["", "left"]],
  79: [["", "right"]],
  84: [["", "top-right"]],
  85: [["氵", "left"], ["氺", "bottom"]],
  86: [["", "left"], ["灬", "bottom"]],
  87: [["爫", "top"]],
  88: [["", "top"]],
  91: [["", "left"]],
  93: [["牜", "left"]],
  94: [["犭", "left"]],
  96: [["王", "left"]],
  104: [["", "top-left"]],
  105: [["", "top"]],
  108: [["", "bottom"]],
  109: [["", "left"]],
  111: [["", "left"]],
  112: [["", "left"]],
  113: [["礻", "left"]],
  115: [["", "left"]],
  116: [["", "top"]],
  118: [["⺮", "top"]],
  119: [["", "left"]],
  120: [["糹", "left"]],
  122: [["罒", "top"]],
  127: [["", "left"]],
  128: [["", "left"]],
  130: [["月", "left"], ["月", "bottom"]],
  137: [["", "left"]],
  140: [["艹", "top"]],
  141: [["", "top-left"]],
  142: [["", "left"]],
  145: [["衤", "left"]],
  146: [["覀", "top"]],
  147: [["", "right"]],
  148: [["", "left"]],
  149: [["", "left"]],
  153: [["", "left"]],
  154: [["", "left"], ["", "bottom"]],
  156: [["", "bottom-left"]],
  157: [["⻊", "left"]],
  158: [["", "left"]],
  159: [["", "left"]],
  162: [["辶", "bottom-left"]],
  163: [["阝", "right"]],
  164: [["", "left"]],
  167: [["", "left"]],
  169: [["", "top-3"]],
  170: [["阝", "left"]],
  172: [["", "right"]],
  173: [["", "top"]],
  177: [["", "left"]],
  181: [["", "right"]],
  184: [["飠", "left"]],
  187: [["", "left"]],
  188: [["", "left"]],
  190: [["", "top"]],
  191: [["", "top-3"]],
  195: [["", "left"]],
  196: [["", "right"]],
};

/** Radicals that must never sit in the same option list: they look the same
 *  (日 曰, 口 囗, the two 阝) … */
const LOOK_ALIKE: number[][] = [
  [72, 73], // 日 曰
  [30, 31], // 口 囗
  [32, 33], // 土 士
  [34, 35, 66], // 夂 夊 攵
  [22, 23], // 匚 匸
  [9, 11, 12], // 人 入 八
  [74, 130], // 月 · 肉 written 月
  [163, 170], // 邑 阜, both 阝
  [10, 16], // 儿 几
  [113, 145], // 礻 衤
  [14, 40], // 冖 宀
  [27, 53], // 厂 广
  [2, 6], // 丨 亅
  [96, 33], // 王 士
];
/** … or their English names are near-synonyms (辵 walk, 走 run, 彳 step). */
const SAME_SENSE: number[][] = [
  [162, 156, 144, 60, 34, 35, 54, 105, 157, 77], // walking and feet
  [181, 185, 176], // head, face
  [149, 73, 135, 180, 30], // speech, say, tongue, sound, mouth
  [132, 49], // self, oneself
  [71, 80, 175], // not, do not, wrong
  [120, 52, 50], // silk, thread, cloth
  [14, 146, 8, 40], // covers, lid, roof
  [31, 22, 23, 17, 20, 13], // enclosures
  [27, 53, 170, 46], // cliff, shelter, mound, mountain
  [172, 196], // the two birds
  [164, 192], // wine
  [177, 178, 107], // leather, skin
  [92, 211], // fang, tooth
  [130, 158, 44, 188, 78], // flesh, body, corpse, bone, death
  [82, 190, 59], // fur, hair, bristle
  [109, 147], // eye, see
  [64, 29, 87], // hand, hand again, claw
  [39, 10], // child, son
  [63, 169], // door, gate
  [115, 119, 199, 202], // grain, rice, wheat, millet
  [18, 69, 62, 79, 110], // blades and weapons
  [85, 47, 15], // water, river, ice
  [108, 121, 193, 206, 98], // dishes, jars, cauldrons
];

/** What a radical tells you about a character that carries it, in plain words,
 *  and the gloss words that show a character really is about that. */
const AREA: Record<number, [label: string, keywords: string]> = {
  9: ["people", "person|people|human|companion|servant|immortal|uncle|buddha|monk|scholar|hero|partner|colleague|actor|official|you|he|him|they|guy|fellow|envoy|spy|nephew"],
  15: ["ice, cold", "ice|cold|freez\\w*|frozen|cool|chill\\w*"],
  18: ["cutting", "cut|knife|blade|sword|slice|chop|carve|engrave|scrape|shave|split|divide|sharp|stab|pierce|slash|sever|trim|prune|peel|scissors|shear|clip|saw|plane"],
  19: ["strength, effort", "strength|power|force|strong|effort|strive|labor|toil|diligent|hardworking|exert|encourage|urge|help|assist|aid|brave|courage|victory|merit|achievement"],
  30: ["mouth: eating, speaking", "eat|drink|bite|chew|swallow|taste|mouth|lip|throat|shout|call|cry|sing|kiss|blow|breathe|sigh|cough|vomit|spit|suck|sip|whistle|bark|roar|laugh|noise|voice|yell|scream|chat|groan|moan|sob|hum|lick|mute|dumb|hoarse|noisy|quarrel|exclaim|murmur|whisper|gasp|pant|sneeze|smack|feed"],
  32: ["earth, ground", "earth|soil|ground|land|dirt|dust|mud|clay|field|site|wall|mound|slope|bank|dam|dike|embankment|pit|tomb|grave|bury|lump|pile|heap|altar|foundation|collapse|border|boundary|territory|tower|castle|fortress|plain|plot|dyke|pagoda"],
  38: ["women, family", "woman|women|female|girl|lady|mother|mom|mum|sister|daughter|wife|aunt|grandma|grandmother|bride|marry|marriage|wed|she|her|maid|nun|concubine|prostitute|pregnan\\w*|pretty|charming|graceful|matchmaker|niece|mistress|beautiful|surname"],
  40: ["houses, rooms", "house|home|room|roof|building|palace|residence|dwell|lodge|guest|household|dormitory|chamber|family|lodging|mansion|shelter|inn"],
  46: ["mountains", "mountain|hill|peak|summit|ridge|cliff|island|islet|crag|gorge|steep|lofty|hillside|mount"],
  50: ["cloth", "cloth|towel|scarf|kerchief|handkerchief|curtain|screen|tent|flag|banner|sail|hat|cap|belt|sash|ribbon|napkin|apron|veil|canopy"],
  53: ["buildings", "house|building|shop|store|hall|shed|hut|temple|warehouse|storehouse|kitchen|factory|workshop|mansion|residence|courtyard|court|office|treasury|corridor|porch|toilet|cabin|villa"],
  60: ["walking, roads", "walk|go|road|path|street|way|step|follow|pursue|wait|return|wander|pace|march|toward|trail"],
  61: ["feelings, thinking", "feel|feeling|emotion|think|thought|mind|heart|love|hate|fear|afraid|angry|anger|rage|sad|sorrow|grief|worry|anxious|anxiety|happy|joy|glad|cheerful|regret|pity|sympath\\w*|miss|remember|forget|memory|hope|wish|desire|intend|patient|patience|lazy|shame|ashamed|embarrass\\w*|resent\\w*|grudge|envy|jealous|kind|loyal|sincere|calm|panic|nervous|scared|terror|dread|pleased|upset|annoy\\w*|doubt|suspect|understand|realize|aware|careful|mood|temper|concern|depressed|bored|indignant|frightened|terrified|grieved|melancholy|worried|loathe|compassion|mercy|comfort|console|intention|idea|fond|cherish|pleasant|joyful|delighted|furious|irritated|vexed|fearful|sorrowful|mournful|sentiment"],
  64: ["hand actions", "hand|hold|grasp|grab|take|pick|pull|push|press|hit|beat|strike|throw|carry|lift|raise|wipe|rub|sweep|shake|wave|touch|pat|pinch|twist|pluck|catch|seize|clap|knock|dig|scratch|hug|embrace|tie|hang|put|place|move|drag|tear|fold|pack|squeeze|point|finger|fist|palm|thumb|slap|stroke|toss|cast|fetch|snatch|support|prop|poke|plug|insert|pound|smash|stir|scoop|pour|spread|pluck|shoulder|rescue|block|resist|capture|arrest|search|grope|fling|hurl|shove|tug|yank|drag|haul|tow|peel|break off|pry|pick up|lift up|hold up|draw"],
  72: ["sun, days, time", "sun|day|daytime|time|hour|date|morning|dawn|evening|dusk|late|early|yesterday|bright|dark|dim|clear|warm|heat|summer|spring|star|shine|sunset|sunrise|period|moment|calendar|noon|sunlight|sunshine|daybreak|fine|dry"],
  75: ["trees, wood", "tree|wood|wooden|timber|forest|woods|branch|root|trunk|stick|pole|rod|board|plank|table|desk|chair|bed|bench|shelf|cabinet|cupboard|box|case|bridge|beam|pillar|column|fruit|plum|peach|pear|apricot|orange|tangerine|lemon|persimmon|cherry|coconut|olive|pine|willow|maple|oak|palm|cedar|cypress|tower|frame|rack|cup|stake|club|cane|comb|chess|coffin|handle|lever|plant|grove|stump|twig|oar|barrel|bucket|trough|ladder|fence|railing|cork|tangerine|pomelo|chestnut|walnut|betel|banyan|camphor|mulberry|elm|birch|sandalwood|laurel|cotton|stool|closet|wardrobe|cabinet"],
  85: ["water, liquids", "water|river|sea|ocean|lake|pond|pool|stream|creek|bay|wave|tide|flood|flow|liquid|wet|damp|moist|wash|rinse|bath|bathe|soak|swim|swimming|float|sink|drown|drip|drop|pour|splash|juice|soup|oil|sweat|tear|tears|saliva|harbor|port|shore|beach|ferry|deep|shallow|dilute|irrigate|leak|boil|steam|foam|mud|marsh|swamp|canal|ditch|dew|drench|sprinkle|spray|melt|dissolve|brook|gulf|strait|dive|thirsty|ripple|current|rapids|torrent|waterfall|pure|turbid|muddy|clear|shower|overflow|spill|soaked|humid|paint|lacquer|gush|surge|billow|drizzle|bubble|snivel|mucus|rinse out|wade|ford|fishing"],
  86: ["fire, heat", "fire|flame|burn|burning|heat|hot|cook|boil|bake|roast|fry|stew|grill|simmer|smoke|ash|ashes|charcoal|coal|lamp|light|candle|torch|blaze|spark|explode|explosion|bomb|cannon|firecracker|scorch|singe|melt|smelt|kiln|stove|furnace|oven|cooked|ripe|brilliant|glitter|dazzling|disaster|calamity|roasted|stir-fry|braise|scald|kindle|ignite|lit|flames|blazing|scorching|warm|bake"],
  93: ["cattle", "cow|ox|bull|cattle|calf|buffalo|herd|livestock|sacrifice"],
  94: ["animals", "dog|wolf|fox|lion|monkey|ape|gorilla|cat|pig|leopard|panther|beast|animal|wild|fierce|ferocious|cruel|savage|hunt|prey|cunning|sly|crazy|mad|hound|jackal|orangutan|otter|raccoon|ferret"],
  96: ["jade, gems", "jade|gem|jewel|pearl|precious|treasure|gemstone|coral|amber|agate|glass|crystal|bead|ring|bracelet|pendant|rose|ball"],
  104: ["illness", "ill|sick|sickness|disease|illness|ache|pain|painful|sore|hurt|itch|itchy|numb|paralysis|epidemic|plague|fever|tumor|cancer|ulcer|wound|scar|pimple|acne|rash|lame|crazy|mad|insane|tired|fatigue|exhausted|thin|emaciated|cure|treat|heal|recover|symptom|malaria|cholera|measles|smallpox|tuberculosis|diarrhea|dysentery|addiction|ailment|weary|mole|wart|hemorrhoid|spasm|cramp|carbuncle"],
  108: ["dishes, vessels", "dish|plate|bowl|basin|tray|cup|box|vessel|container|pot|tub"],
  109: ["eyes, seeing", "eye|eyes|see|look|watch|gaze|stare|glance|peek|peep|blink|wink|sleep|asleep|nap|doze|blind|sight|vision|eyelash|eyebrow|pupil|glare|squint|observe|inspect|sleepy|aim"],
  112: ["stone, rock", "stone|rock|pebble|gravel|boulder|mineral|ore|brick|cement|concrete|hard|solid|firm|grind|mill|polish|smash|break|crush|broken|shatter|pound|bump|collide|knock|monument|tablet|stele|alkali|sulfur|silicon|arsenic|magnet|magnetic|inkstone|wharf|pier|dock|quay|cannon|reef|carbon|iodine|phosphorus|boron|chop|cut down"],
  113: ["gods, ritual", "god|gods|deity|divine|spirit|spiritual|sacred|holy|worship|sacrifice|pray|prayer|bless|blessing|fortune|luck|auspicious|omen|disaster|calamity|misfortune|ancestor|shrine|altar|rite|ritual|ceremony|etiquette|taboo|prohibit|forbid|zen|meditation|happiness"],
  115: ["grain, crops", "grain|rice|crop|crops|cereal|wheat|millet|seedling|harvest|autumn|stalk|straw|seed|sow|paddy|tax|rent"],
  116: ["holes, openings", "hole|cave|cavity|pit|den|nest|burrow|empty|hollow|window|peep|pierce|penetrate|dig|narrow|tunnel|hole up|cellar"],
  118: ["bamboo things", "bamboo|basket|box|chopsticks|pen|brush|flute|pipe|tube|arrow|fence|hedge|sieve|strainer|slip|tally|raft|mat|hoop|cage|pole|rod|sign|lot|section|chapter|book|letter|trunk|suitcase"],
  119: ["rice, grains", "rice|grain|flour|powder|porridge|congee|gruel|cake|dumpling|sugar|candy|sweets|paste|glue|sticky|starch|bran|coarse|refined|kernel|food|provisions"],
  120: ["thread, textiles", "thread|silk|string|rope|cord|line|wire|yarn|cotton|cloth|fabric|textile|weave|knit|sew|embroider|tie|bind|knot|wrap|wind|twist|braid|net|web|ribbon|band|fine|thin|tight|continue|connect|join|red|green|purple|paper|fiber|spin|tangle|entangle|twine|stitch|mend|seam|lace|gauze|satin|reel|coil|tie up|bandage|crimson|scarlet|brocade|velvet|cotton wool|tassel"],
  122: ["nets", "net|catch|trap|snare|punish|crime|guilt"],
  128: ["ears, hearing", "ear|ears|hear|listen|deaf|hearing"],
  130: ["body parts", "body|flesh|meat|fat|belly|stomach|abdomen|leg|foot|arm|shoulder|back|waist|chest|breast|brain|face|cheek|neck|skin|muscle|organ|liver|lung|kidney|intestine|bowel|gall|spleen|bladder|womb|navel|hip|thigh|knee|calf|elbow|wrist|limb|swell|swollen|plump|greasy|tendon|gland|pulse|vein|artery|pus|tumor|fetus|embryo|armpit|buttocks|lungs|guts|ribs|rib|bosom|bladder|grease|lard|obese|shin|gut"],
  137: ["boats", "boat|ship|vessel|cabin|deck|rudder|sail|navigate|warship|craft"],
  140: ["plants", "plant|grass|herb|flower|leaf|leaves|vegetable|fruit|tea|seed|sprout|bud|stem|vine|weed|lawn|straw|hay|mushroom|fungus|onion|garlic|ginger|lotus|orchid|chrysanthemum|rose|jasmine|lily|bloom|blossom|wither|lush|luxuriant|medicine|drug|berry|strawberry|grape|banana|apple|eggplant|tomato|potato|yam|taro|carrot|radish|spinach|celery|mustard|cabbage|lettuce|thatch|reed|moss|bitter|indigo|scallion|chives|coriander|lavender|sesame|hemp|ramie|cane|sugarcane|mulberry|beet|turnip|bean sprouts|pea|peanut|thistle|thorns|wild|weeds|sweet potato|pepper"],
  142: ["insects, small creatures", "insect|bug|worm|snake|serpent|frog|toad|shrimp|prawn|crab|clam|oyster|snail|spider|ant|bee|wasp|fly|mosquito|butterfly|moth|cicada|cricket|locust|grasshopper|dragonfly|silkworm|caterpillar|flea|louse|bat|lizard|scorpion|centipede|earthworm|leech|mussel|honey|wax|egg|cockroach|tadpole|python|mantis"],
  145: ["clothing", "clothes|clothing|garment|dress|shirt|skirt|trousers|pants|coat|jacket|robe|gown|sock|socks|stocking|sleeve|collar|lining|quilt|blanket|wear|bag|pocket|sack|pouch|patch|mend|naked|underwear|shorts|lapel|padded|inside|wrap"],
  149: ["speech, language", "speak|speech|say|talk|tell|word|words|language|dialect|discuss|debate|argue|explain|read|recite|poem|poetry|lesson|ask|inquire|promise|lie|deceive|praise|thank|apologize|request|invite|please|record|note|translate|interpret|comment|criticize|blame|scold|curse|joke|story|chat|negotiate|consult|advise|persuade|warn|declare|announce|prove|testimony|witness|sue|lawsuit|slander|satire|riddle|proverb|admit|pronunciation|tone|theory|opinion|honest|sincere|flatter|boast|gossip|rumor|exhort|admonish|instruct|lecture|interrogate|question|accuse|refute|plead|statement|talks|oath|vow|swear|ridicule|mock|commend|eulogize|chant|narrate|interview|consultation|dictionary|proverb|saying|idiom|verb|noun|phrase"],
  154: ["money, value", "money|wealth|riches|treasure|valuable|expensive|cheap|price|cost|fee|expense|pay|buy|sell|trade|goods|merchandise|commodity|capital|fund|funds|asset|assets|debt|owe|loan|lend|tax|tribute|gift|present|bestow|reward|prize|compensate|gamble|bet|bribe|greedy|poor|poverty|earn|profit|gain|purchase|account|bill|costly|precious|peddle|resources|property|finance"],
  157: ["feet, walking", "foot|feet|walk|run|jump|leap|hop|kick|step|tread|trample|stamp|stumble|trip|fall|kneel|squat|crouch|track|trace|footprint|path|road|heel|toe|limp|lame|dance|pace|follow|tiptoe|skip|bounce"],
  159: ["vehicles", "vehicle|car|cart|carriage|chariot|wagon|truck|wheel|axle|shaft|tire|tyre|rail|track|turn|rotate|revolve|roll|transport|haul|load|army|military|troops|sedan"],
  162: ["movement, travel", "go|walk|move|travel|road|way|path|route|far|near|distant|send|deliver|transport|pass|cross|enter|advance|retreat|return|escape|flee|chase|pursue|follow|meet|welcome|arrive|reach|leave|depart|quick|fast|slow|late|hurry|tour|stroll|wander|migrate|patrol|approach|avoid|dodge|lost|stray|through|transmit|circulate|rapid|encounter|pass through|go back|run away|speed|remote|detour|trace|go against|catch up|proceed"],
  163: ["towns, places", "city|town|village|county|district|region|state|capital|suburb|suburbs|outskirts|neighbor|neighbour|neighborhood|countryside|post|mail"],
  164: ["alcohol, fermented things", "wine|alcohol|liquor|drunk|intoxicated|brew|ferment|vinegar|sauce|pickle|yeast|sober|toast|sour|acid"],
  167: ["metal", "metal|gold|silver|copper|bronze|iron|steel|tin|lead|zinc|aluminum|aluminium|nickel|platinum|mercury|money|coin|cash|key|lock|nail|needle|pin|hook|chain|bell|clock|pot|pan|wok|sword|blade|saw|hammer|drill|chisel|spade|shovel|hoe|file|mirror|sharp|pointed|forge|weld|rust|bracelet|button|anchor|pliers|tongs|rivet|cadmium|manganese|tungsten|sodium|calcium|magnesium|potassium|uranium|barium|cobalt|lithium|titanium|chromium|radium|pan|plow"],
  169: ["doors, gates", "door|gate|doorway|entrance|threshold|bolt|latch|shut|close|open|pavilion|chamber"],
  170: ["hills, terrain", "hill|mound|slope|steep|cliff|bank|dam|dike|terrain|high|climb|ascend|descend|fall|sink|pit|trap|danger|dangerous|obstacle|block|obstruct|barrier|separate|partition|border|boundary|frontier|defend|guard|courtyard|yard|steps|stairs|land|continent|shore|sunny|shady|narrow|defile|embankment|rugged"],
  172: ["birds", "bird|sparrow|hawk|eagle|falcon|goose|chicken|hen|rooster|cock|pheasant|fowl|chick"],
  173: ["weather", "rain|snow|cloud|clouds|thunder|lightning|fog|mist|frost|dew|hail|storm|shower|drizzle|sleet|weather|haze|rainbow"],
  177: ["leather", "leather|hide|shoe|shoes|boot|boots|saddle|whip|bridle|rein"],
  181: ["head, face", "head|face|forehead|neck|throat|cheek|chin|jaw|top|summit|crown|skull|bow|nod|kowtow|complexion|beard"],
  184: ["food, eating", "food|eat|meal|dinner|rice|noodle|noodles|dumpling|dumplings|cake|biscuit|cookie|bun|bread|pastry|hungry|starve|famine|full|feed|drink|beverage|restaurant|cuisine|feast|banquet|bait|stuffing|cooked rice|pancake"],
  187: ["horses", "horse|mule|donkey|camel|ride|gallop|trot|drive|steed|tame"],
  188: ["bones", "bone|bones|skeleton|skull|body|marrow"],
  190: ["hair", "hair|beard|mustache|whisker|whiskers|mane|bun"],
  195: ["fish", "fish|shark|whale|carp|eel|salmon|tuna|cod|squid|abalone|crocodile|alligator|scale|scales|fin|gill|fresh"],
  196: ["birds", "bird|duck|goose|chicken|pigeon|dove|crow|magpie|parrot|swan|crane|eagle|hawk|owl|gull|swallow|oriole|phoenix"],
};

/** Areas that overlap: a character from one could fairly be guessed as the
 *  other (腳 foot is "body parts" and "feet"), so they never share an option list. */
const AREA_OVERLAP: number[][] = [
  [30, 149, 184, 164, 119], // mouth, speech, food, drink
  [162, 157, 60, 156, 159, 137, 187], // going places
  [85, 173, 15], // water and weather
  [75, 140, 118, 115, 119], // plants
  [9, 38], // people
  [130, 188, 181, 109, 128, 190, 157, 64], // the body
  [32, 46, 112, 170, 163, 116], // ground and places
  [40, 53, 169, 116, 163], // buildings
  [120, 50, 145, 177, 122], // cloth
  [167, 154, 96], // metal, money, gems
  [86, 72], // fire and sun
  [18, 167, 19], // blades
  [94, 93, 187, 142, 195, 196, 172], // animals
  [104, 130, 61], // illness, body, feelings
  [108, 184, 164], // dishes and food
  [113, 61], // ritual and feeling
];

// ---------- pure ----------

export const PER_SET = 6;
const RADICAL_ID = 20000; // item id = 20000 + Kangxi number
/** A character's weight in the path order, by TOCFL band (1 = first taught). */
const BAND_WEIGHT: Record<number, number> = { 1: 6, 2: 5, 3: 4, 4: 3, 5: 2, 6: 1, 7: 1 };

export type RadRow = {
  id: number;
  trad: string;
  pinyin: string | null;
  zhuyin: string | null;
  gloss: string | null;
  data: ItemData;
};
export type CharRow = {
  id: number;
  kind: "char" | "component";
  trad: string;
  pinyin: string | null;
  zhuyin: string | null;
  gloss: string | null;
  radical: number | null;
  band: number | null;
  /** Parts by origin (Dong Chinese): the character or component, and its role. */
  parts: Array<{ c: string; role: string }>;
  /** Further senses after `gloss` (the seed's corrected entry), when it has them. */
  senses?: string[] | null;
};

/** A word row: a character whose own gloss says nothing borrows its commonest word's. */
export type WordRow = {
  trad: string;
  gloss: string | null;
  rank?: number | null; // frequency rank, 1 = commonest
};

export type Rad = {
  id: number;
  n: number;
  c: string;
  meaning: string;
  p?: string;
  z?: string;
  strokes?: number;
  term?: string;
  hint?: string;
  forms?: Forms;
  /** Variant forms as shown (seed order, unprintable ones swapped or dropped). */
  variants: string[];
  /** Every form that counts as this radical when matching a character's parts. */
  match: string[];
  score: number;
  count: number;
  /** Position in the path, 0 = most useful. */
  rank: number;
};
export type Ch = {
  id: number;
  t: string;
  p?: string;
  z?: string;
  gloss: string;
  radical: number;
  band: number;
  parts: Array<{ c: string; role: string }>;
  /** The form of its radical this character visibly carries (氵 in 河), if any. */
  as?: string;
  /** That form carries the meaning (semantic or iconic), not just the filing. */
  semantic: boolean;
};
export type World = {
  /** Path order: most useful first. */
  radicals: Rad[];
  byN: Map<number, Rad>;
  /** Characters filed under each radical, easiest band first. */
  chars: Map<number, Ch[]>;
  total: number;
  /** form → the radicals written that way (阝 → 邑 and 阜). */
  owners: Map<string, number[]>;
  /** Everything a character is made of, by origin and by shape, all the way down. */
  inside: (t: string) => Set<string>;
};

const groupsOf = (groups: number[][]): Map<number, Set<number>> => {
  const m = new Map<number, Set<number>>();
  for (const g of groups)
    for (const a of g) {
      const s = m.get(a) ?? new Set<number>();
      for (const b of g) if (b !== a) s.add(b);
      m.set(a, s);
    }
  return m;
};
const CLASH = groupsOf([...LOOK_ALIKE, ...SAME_SENSE]);
const AREA_CLASH = groupsOf(AREA_OVERLAP);

/** Two radicals that may not appear together as options. */
export const clash = (a: number, b: number): boolean => a === b || (CLASH.get(a)?.has(b) ?? false);
const areaClash = (a: number, b: number): boolean =>
  clash(a, b) || (AREA_CLASH.get(a)?.has(b) ?? false) || (AREA[a] !== undefined && AREA[a]?.[0] === AREA[b]?.[0]);

const isBmp = (s: string): boolean => (s.codePointAt(0) ?? 0) <= 0xffff;

/** The glyph to display for a form, or null when it has none worth showing. */
export const shownForm = (form: string): string | null =>
  form in SHOW_AS ? SHOW_AS[form]! : isBmp(form) ? form : null;

// "used in 蘋果" points at a word; "used in questions" (呢) is a real gloss.
const WEAK_SENSE = /^(surname|variant of|old variant|used in \p{Script=Han}|see |abbr\.|bound form|equivalent to|also pr\b|also written)/iu;
const trimSense = (sense: string, max = 40): string => {
  if (sense.length <= max) return sense;
  const comma = sense.indexOf(",");
  if (comma >= 10 && comma <= max) return sense.slice(0, comma);
  const cut = sense.lastIndexOf(" ", max);
  return `${sense.slice(0, cut > 10 ? cut : max)}…`;
};

/** Short English for a dictionary gloss: no classifiers, brackets or
 *  cross-references, at most two senses. `prefer` pulls in the sense that
 *  matches it, so a reveal shows the meaning the radical points at. */
export function shortGloss(gloss: string | null | undefined, prefer?: RegExp): string {
  if (!gloss) return "";
  // "(學校) school": the gloss of the word a character's reading came from.
  const eg = gloss.match(/^\((\p{Script=Han}{2,})\) (.*)$/u);
  if (eg) return `${shortGloss(eg[2], prefer)} (${eg[1]})`;
  const split = (text: string): string[] =>
    text
      .replace(/CL:[^;]*/g, "")
      .replace(/\[[^\]]*\]/g, "")
      .replace(/(\p{Script=Han}+)\|\p{Script=Han}+/gu, "$1")
      .split(";")
      .map((x) => x.replace(/\s+/g, " ").replace(/^[,\s]+|[,.\s]+$/g, ""))
      .filter((x) => /[a-z]/i.test(x)); // "道[dao4]", left over from a split classifier list
  let senses = split(gloss.replace(/\([^)]*\)/g, ""));
  // A gloss that is one long bracket: keep its words rather than nothing.
  if (senses.length === 0) senses = split(gloss.replace(/[()]/g, ""));
  const plain = senses.filter((x) => !WEAK_SENSE.test(x));
  const use = plain.length > 0 ? plain : senses;
  if (use.length === 0) return gloss.trim();
  const first = use[0]!;
  const hit = prefer ? use.find((x) => prefer.test(x.toLowerCase())) : undefined;
  const picked = (hit && hit !== first ? [first, hit] : use.slice(0, 2)).map((x) => trimSense(x));
  const out = picked.join("; ");
  return out.length <= 44 ? out : picked[0]!;
}

const areaRe = new Map<number, RegExp>();
function areaWords(n: number): RegExp | null {
  const a = AREA[n];
  if (!a) return null;
  let re = areaRe.get(n);
  if (!re) {
    re = new RegExp(`\\b(?:to )?(?:${a[1]})(?:s|es|d|ed|ing)?\\b`);
    areaRe.set(n, re);
  }
  return re;
}

const toneless = (p: string): string => p.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Each character's commonest word of two or more characters. */
function commonestWords(words: WordRow[]): Map<string, WordRow> {
  const out = new Map<string, WordRow>();
  for (const wd of words) {
    if ([...wd.trad].length < 2 || !wd.gloss) continue;
    for (const c of new Set(wd.trad)) {
      const had = out.get(c);
      if (!had || (wd.rank ?? 1e9) < (had.rank ?? 1e9)) out.set(c, wd);
    }
  }
  return out;
}

/** The gloss to show for a character. Readings and glosses are the seed's
 *  (Taiwan readings, corrected in data/seed/fixes.json). A gloss that only
 *  points elsewhere (蘋 "used in 蘋果") or spells the sound (媽 "ma") gives way
 *  to the character's other senses, then to its commonest word: "(蘋果) apple". */
export function glossOf(row: Pick<CharRow, "pinyin" | "gloss" | "senses">, eg?: WordRow): string {
  const sound = toneless((row.pinyin ?? "").toLowerCase());
  const says = (g: string): boolean =>
    g !== "" && toneless(g.toLowerCase()) !== sound && !g.split(";").every((x) => WEAK_SENSE.test(x.trim()));
  const gloss = (row.gloss ?? "").trim();
  if (says(gloss)) return gloss;
  const senses = (row.senses ?? []).map((x) => x.trim()).filter(says);
  if (senses.length > 0) return senses.join("; ");
  if (eg?.gloss) return `(${eg.trad}) ${eg.gloss}`;
  return gloss;
}

/** Build the world from item rows. `shape` is the visible decomposition
 *  (item_components): pairs of a character and one component it shows.
 *  `words` is the word list, for characters whose own gloss says nothing. */
export function makeWorld(
  rads: RadRow[],
  rows: CharRow[],
  shape: Array<{ c: string; k: string }> = [],
  words: WordRow[] = [],
): World {
  const egOf = commonestWords(words);
  const byN = new Map<number, Rad>();
  const owners = new Map<string, number[]>();
  for (const r of rads) {
    const d = r.data;
    const n = d.n ?? r.id - RADICAL_ID;
    const seedVariants = d.variants ?? [];
    const variants: string[] = [];
    for (const v of seedVariants) {
      const shown = shownForm(v);
      if (shown && shown !== r.trad && !variants.includes(shown)) variants.push(shown);
    }
    const match = [...new Set([r.trad, ...seedVariants, ...variants, ...(ALIAS[n] ?? [])])];
    byN.set(n, {
      id: r.id,
      n,
      c: r.trad,
      meaning: MEANING[n] ?? r.gloss ?? "",
      p: r.pinyin ?? undefined,
      z: r.zhuyin ?? undefined,
      strokes: d.strokes,
      term: d.term ?? undefined,
      hint: d.etym?.hint,
      forms: d.etym?.forms,
      variants,
      match,
      score: 0,
      count: 0,
      rank: 0,
    });
    for (const f of match) owners.set(f, [...(owners.get(f) ?? []), n]);
  }

  // What each character is made of: parts by origin plus visible components.
  const made = new Map<string, Set<string>>();
  const add = (c: string, k: string) => {
    if (!k || k === c || k === "◎") return;
    const s = made.get(c) ?? new Set<string>();
    s.add(k);
    made.set(c, s);
  };
  for (const row of rows) for (const p of row.parts) add(row.trad, p.c);
  for (const s of shape) add(s.c, s.k);
  const memo = new Map<string, Set<string>>();
  const inside = (t: string): Set<string> => {
    const hit = memo.get(t);
    if (hit) return hit;
    const out = new Set<string>();
    memo.set(t, out); // guards against a cycle in the data
    for (const k of made.get(t) ?? []) {
      out.add(k);
      for (const deeper of inside(k)) out.add(deeper);
    }
    return out;
  };

  const chars = new Map<number, Ch[]>();
  const seen = new Set<string>();
  let total = 0;
  for (const row of rows) {
    if (row.kind !== "char" || row.radical == null || seen.has(row.trad)) continue;
    seen.add(row.trad);
    const rad = byN.get(row.radical);
    if (!rad) continue;
    total++;
    const band = row.band ?? 7;
    rad.count++;
    rad.score += BAND_WEIGHT[band] ?? 1;
    // Its own parts name the form; failing that, a form it shows that belongs
    // to no other radical (明 is 囧 + 月 by origin, but it shows 日).
    const part = row.parts.find((p) => rad.match.includes(p.c));
    const shown =
      part?.c ??
      (row.trad === rad.c
        ? undefined
        : [...(made.get(row.trad) ?? [])].find((k) => rad.match.includes(k) && owners.get(k)?.length === 1));
    const list = chars.get(rad.n) ?? [];
    list.push({
      id: row.id,
      t: row.trad,
      p: row.pinyin ?? undefined,
      z: row.zhuyin ?? undefined,
      gloss: glossOf(row, egOf.get(row.trad)),
      radical: rad.n,
      band,
      parts: row.parts,
      as: shown,
      semantic: part ? part.role === "semantic" || part.role === "iconic" : false,
    });
    chars.set(rad.n, list);
  }
  for (const list of chars.values()) list.sort((a, b) => a.band - b.band || a.id - b.id);

  // Usefulness order; ties (the rare radicals with no characters here) fall
  // back to fewer strokes, then the Kangxi number, so the order never shifts.
  const radicals = [...byN.values()].sort(
    (a, b) => b.score - a.score || b.count - a.count || (a.strokes ?? 99) - (b.strokes ?? 99) || a.n - b.n,
  );
  radicals.forEach((r, i) => (r.rank = i));
  return { radicals, byN, chars, total, owners, inside };
}

/** The path: radicals in order, six to a set. */
export function pathSets(w: World): Rad[][] {
  const sets: Rad[][] = [];
  for (let i = 0; i < w.radicals.length; i += PER_SET) sets.push(w.radicals.slice(i, i + PER_SET));
  return sets;
}

/** Every radical some part of this character could be taken for. */
export function radicalsIn(w: World, t: string): Set<number> {
  const out = new Set<number>();
  for (const k of [t, ...w.inside(t)]) for (const n of w.owners.get(k) ?? []) out.add(n);
  return out;
}

/** Variant forms worth drilling: form → the characters here that carry it. */
export function variantUse(w: World, r: Rad): Array<{ form: string; shown: string; chars: Ch[] }> {
  const by = new Map<string, Ch[]>();
  for (const ch of w.chars.get(r.n) ?? []) {
    if (!ch.as || ch.as === r.c) continue;
    by.set(ch.as, [...(by.get(ch.as) ?? []), ch]);
  }
  const out: Array<{ form: string; shown: string; chars: Ch[] }> = [];
  for (const [form, list] of by) {
    const shown = shownForm(form);
    if (!shown || !r.variants.includes(shown) || list.length < 3) continue;
    const prev = out.find((o) => o.shown === shown);
    if (prev) prev.chars.push(...list);
    else out.push({ form, shown, chars: [...list] });
  }
  return out.sort((a, b) => b.chars.length - a.chars.length);
}

/** "氵 left · 氺 bottom" — where the radical usually sits, or undefined. */
export function positionText(r: Rad): string | undefined {
  const rows = POSITION[r.n];
  if (!rows) return undefined;
  return rows.map(([form, where]) => `${form || r.c} ${WHERE_LABEL[where]}`).join(" · ");
}

export const areaOf = (n: number): string | undefined => AREA[n]?.[0];

/** The radical's form inside this character, as displayed (氵 in 河, 月 in 腳). */
const formIn = (ch: Ch, r: Rad): string => (ch.as ? (shownForm(ch.as) ?? r.c) : r.c);

const tokenOfChar = (ch: Ch): Token => ({ t: ch.t, p: ch.p, z: ch.z, g: shortGloss(ch.gloss) || undefined });

/** Example characters for a card: the radical visibly present, easiest first,
 *  spread over its forms (心 and 忄 both get a turn). */
export function examplesFor(w: World, r: Rad, max = 6): Ch[] {
  const all = (w.chars.get(r.n) ?? []).filter((ch) => ch.t !== r.c);
  const carrying = all.filter((ch) => ch.semantic);
  const visible = all.filter((ch) => ch.as);
  const pool = carrying.length >= 4 ? carrying : visible.length >= 2 ? visible : all;
  const byForm = new Map<string, Ch[]>();
  for (const ch of pool) byForm.set(ch.as ?? "", [...(byForm.get(ch.as ?? "") ?? []), ch]);
  const queues = [...byForm.values()].sort((a, b) => b.length - a.length);
  const out: Ch[] = [];
  for (let i = 0; out.length < max && queues.some((q) => q.length > i); i++) {
    for (const q of queues) if (q[i] && out.length < max) out.push(q[i]!);
  }
  return out.sort((a, b) => a.band - b.band || a.id - b.id);
}

export function radicalCard(w: World, r: Rad): Exercise {
  return {
    id: `card-${r.n}`,
    itemIds: [r.id],
    type: "radical_card",
    radical: r.c,
    n: r.n,
    variants: r.variants,
    meaning: r.meaning,
    p: r.p,
    z: r.z,
    strokes: r.strokes,
    position: positionText(r),
    note: r.hint,
    forms: r.forms,
    examples: examplesFor(w, r).map((ch) => {
      const as = formIn(ch, r);
      return { char: tokenOfChar(ch), as: as !== r.c ? as : undefined };
    }),
  };
}

// ----- drills -----

type Seed = number;
const mix = (seed: Seed, salt: number): number => (Math.imul(seed ^ Math.imul(salt, 0x9e3779b1), 2654435761) >>> 0) % 2147483647;

/** Other radicals to offer as wrong answers: ones from the same stretch of
 *  the path first (they are the ones being learned), never one that clashes
 *  with the answer or with another option. */
export function distractors(
  w: World,
  r: Rad,
  n: number,
  seed: Seed,
  ok: (d: Rad) => boolean = () => true,
  clashes: (a: number, b: number) => boolean = clash,
): Rad[] {
  const end = (Math.floor(r.rank / PER_SET) + 2) * PER_SET;
  const near = shuffle(w.radicals.filter((d) => d.rank < end), seed);
  const far = shuffle(w.radicals.filter((d) => d.rank >= end), seed);
  const out: Rad[] = [];
  for (const d of [...near, ...far]) {
    if (out.length >= n) break;
    if (clashes(d.n, r.n) || !ok(d) || out.some((o) => clashes(o.n, d.n))) continue;
    out.push(d);
  }
  return out;
}

const place = <T,>(answer: T, wrong: T[], seed: Seed): { options: T[]; answer: number } => {
  const options = shuffle([answer, ...wrong], seed);
  return { options, answer: options.indexOf(answer) };
};

const glyphFace = (r: Rad, withMeaning = false): PickFace => ({
  glyph: { c: r.c, form: "modern", n: 0 },
  sub: withMeaning ? r.meaning : r.variants.length > 0 ? r.variants.join(" ") : undefined,
});

const nameOf = (r: Rad): string => (r.variants.length > 0 ? `${r.c} (${r.variants.join(" ")})` : r.c);

/** 水 → "water". */
export function glyphToMeaning(w: World, r: Rad, seed: Seed): Exercise {
  const wrong = distractors(w, r, 3, seed);
  const { options, answer } = place(r, wrong, mix(seed, 1));
  return {
    id: `gm-${r.n}`,
    itemIds: [r.id],
    type: "pick",
    prompt: "What does this radical mean?",
    stem: glyphFace(r),
    options: options.map((o) => ({ text: o.meaning })),
    answer,
    layout: "list",
  };
}

/** "water" → 水. */
export function meaningToGlyph(w: World, r: Rad, seed: Seed): Exercise {
  const wrong = distractors(w, r, 5, seed);
  const { options, answer } = place(r, wrong, mix(seed, 2));
  return {
    id: `mg-${r.n}`,
    itemIds: [r.id],
    type: "pick",
    prompt: "Which radical is it?",
    stem: { text: r.meaning },
    options: options.map((o) => glyphFace(o)),
    answer,
    layout: "grid",
  };
}

/** 氵 → 水. The other radical written the same way (阝: 阜 or 邑) is always
 *  offered, with the side it sits on in the question. */
export function variantToBase(w: World, r: Rad, seed: Seed): Exercise | null {
  const uses = variantUse(w, r);
  if (uses.length === 0) return null;
  const use = uses[mix(seed, 3) % uses.length]!;
  const twins = (w.owners.get(use.shown) ?? []).filter((n) => n !== r.n).map((n) => w.byN.get(n)!);
  const where = POSITION[r.n]?.filter(([f]) => f === use.shown).map(([, at]) => WHERE_LABEL[at]);
  const eg = use.chars.slice(0, 3).map((ch) => ch.t).join(" ");
  const others = distractors(w, r, 3 - twins.length, seed, (d) => !twins.includes(d) && d.c !== use.shown);
  const { options, answer } = place(r, [...twins, ...others], mix(seed, 4));
  return {
    id: `vb-${r.n}`,
    itemIds: [r.id],
    type: "pick",
    prompt: "This shape is a form of which radical?",
    stem: {
      glyph: { c: use.shown, form: "modern", n: 0 },
      sub: twins.length > 0 && where?.length ? `on the ${where.join(" or ")}, as in ${eg}` : `as in ${eg}`,
    },
    options: options.map((o) => glyphFace(o, true)),
    answer,
    explain: `${use.shown} is ${r.c} ${r.meaning}${r.term ? ` — called ${r.term.split(" ")[0]}` : ""}.`,
    layout: "list",
  };
}

const pickOne = <T,>(list: T[], seed: Seed): T | undefined => (list.length > 0 ? list[seed % list.length] : undefined);

/** A component phones can draw: the main CJK block. Extension A/B forms
 *  (𦘔 in 津, 𠯑 in 話) come out as an empty box on most devices. */
const printable = (c: string): boolean => {
  const cp = c.codePointAt(0) ?? 0;
  return [...c].length === 1 && cp >= 0x4e00 && cp <= 0x9fff;
};

const soundPart = (ch: Ch): string | undefined => {
  const c = ch.parts.find((p) => p.role === "phonetic" && p.c !== "◎")?.c;
  return c && printable(c) ? c : undefined;
};

const ROLE_WORD: Record<string, string> = { semantic: "meaning", phonetic: "sound", iconic: "picture" };

/** "海 ocean = 氵 (meaning) + 每 (sound). 氵 is 水 water." — from the parts data. */
function madeOf(ch: Ch, r: Rad): string {
  const form = formIn(ch, r);
  const parts = ch.parts
    .filter((p) => p.c !== "◎")
    .map((p) => {
      if (r.match.includes(p.c)) return ROLE_WORD[p.role] ? `${form} (${ROLE_WORD[p.role]})` : form;
      if (!printable(p.c)) return p.role === "phonetic" ? "a sound part" : "another part";
      return ROLE_WORD[p.role] ? `${p.c} (${ROLE_WORD[p.role]})` : p.c;
    });
  const head = `${ch.t} ${shortGloss(ch.gloss)}`;
  const tail = form === r.c ? `${r.c}: ${r.meaning}.` : `${form} is ${r.c} ${r.meaning}.`;
  return parts.length >= 2 ? `${head} = ${parts.join(" + ")}. ${tail}` : `${head}. ${tail}`;
}

/** Characters that show the radical, those where it carries the meaning first. */
const showing = (w: World, r: Rad): Ch[] => {
  const list = (w.chars.get(r.n) ?? []).filter((ch) => ch.as && ch.t !== r.c);
  return [...list.filter((ch) => ch.semantic), ...list.filter((ch) => !ch.semantic)].slice(0, 12);
};

/** Which radical is in 語? */
export function radicalInChar(w: World, r: Rad, seed: Seed): Exercise | null {
  const ch = pickOne(showing(w, r), mix(seed, 5));
  if (!ch) return null;
  const present = radicalsIn(w, ch.t);
  const wrong = distractors(w, r, 3, seed, (d) => !present.has(d.n));
  const { options, answer } = place(r, wrong, mix(seed, 6));
  return {
    id: `in-${r.n}`,
    itemIds: [r.id],
    type: "pick",
    prompt: "Which radical is this character filed under?",
    stem: { glyph: { c: ch.t, form: "modern", n: 0 } },
    options: options.map((o) => glyphFace(o, true)),
    answer,
    explain: madeOf(ch, r),
    layout: "list",
  };
}

/** Which of these has the water radical? */
export function whichHas(w: World, r: Rad, seed: Seed): Exercise | null {
  const ch = pickOne(showing(w, r), mix(seed, 7));
  if (!ch) return null;
  // Wrong answers: characters of a similar level, filed elsewhere, with nothing
  // inside them that is, or looks like, this radical.
  const banned = new Set([r.n, ...(CLASH.get(r.n) ?? [])]);
  const others: Ch[] = [];
  const from = shuffle(w.radicals.filter((d) => !banned.has(d.n) && (w.chars.get(d.n)?.length ?? 0) > 0), seed);
  for (const d of from) {
    if (others.length >= 3) break;
    const cands = (w.chars.get(d.n) ?? []).filter(
      (c) => Math.abs(c.band - ch.band) <= 1 && ![...radicalsIn(w, c.t)].some((n) => banned.has(n)),
    );
    const c = pickOne(cands, mix(seed, 8 + d.n));
    if (c) others.push(c);
  }
  if (others.length < 3) return null;
  const { options, answer } = place(ch, others, mix(seed, 9));
  return {
    id: `has-${r.n}`,
    itemIds: [r.id],
    type: "pick",
    prompt: `Which character has the ${r.meaning} radical?`,
    stem: glyphFace(r),
    options: options.map((o) => ({ glyph: { c: o.t, form: "modern", n: 0 } })),
    answer,
    explain: madeOf(ch, r),
    layout: "grid",
  };
}

/** A character he has not met: what is it probably about? Only characters whose
 *  radical carries the meaning and whose gloss shows it, so the reveal pays off. */
export function guessArea(w: World, r: Rad, seed: Seed): Exercise | null {
  const area = AREA[r.n];
  const re = areaWords(r.n);
  if (!area || !re) return null;
  const fits = (w.chars.get(r.n) ?? []).filter(
    (ch) => ch.semantic && ch.t !== r.c && re.test(ch.gloss.toLowerCase().replace(/\([^)]*\)/g, "")),
  );
  const harder = fits.filter((ch) => ch.band >= 3);
  const ch = pickOne(harder.length >= 3 ? harder : fits, mix(seed, 10));
  if (!ch) return null;
  const present = radicalsIn(w, ch.t);
  const wrong = distractors(w, r, 3, seed, (d) => AREA[d.n] !== undefined && !present.has(d.n), areaClash);
  if (wrong.length < 3) return null;
  const { options, answer } = place(r, wrong, mix(seed, 11));
  const sound = soundPart(ch);
  const form = formIn(ch, r);
  return {
    id: `area-${r.n}`,
    itemIds: [r.id],
    type: "pick",
    prompt: "New character. Going by its radical, what is it about?",
    stem: { glyph: { c: ch.t, form: "modern", n: 0 }, highlight: true },
    options: options.map((o) => ({ text: AREA[o.n]![0] })),
    answer,
    explain:
      `${ch.t} = ${shortGloss(ch.gloss, re)}. ${form === r.c ? r.c : `${form} (${r.c})`} ${r.meaning} carries the meaning` +
      (sound && sound !== form ? `; ${sound} gives the sound.` : ch.parts.some((p) => p.role === "phonetic") ? "; the other part gives the sound." : "."),
    layout: "list",
  };
}

export type DrillKind = "gm" | "mg" | "vb" | "in" | "has" | "area";
const BUILDERS: Record<DrillKind, (w: World, r: Rad, seed: Seed) => Exercise | null> = {
  gm: glyphToMeaning,
  mg: meaningToGlyph,
  vb: variantToBase,
  in: radicalInChar,
  has: whichHas,
  area: guessArea,
};
export const drill = (w: World, r: Rad, kind: DrillKind, seed: Seed): Exercise | null =>
  BUILDERS[kind](w, r, mix(seed, r.n * 7 + kind.length + kind.charCodeAt(0)));

const drills = (w: World, rads: Rad[], kinds: DrillKind[], seed: Seed): Exercise[] => {
  const out: Exercise[] = [];
  for (const kind of kinds) for (const r of rads) {
    const e = drill(w, r, kind, seed);
    if (e) out.push(e);
  }
  return out;
};

/** Same radical never twice in a row where it can be helped. */
function spread(list: Exercise[], seed: Seed): Exercise[] {
  const out = shuffle([...list], seed);
  for (let i = 1; i < out.length; i++) {
    if (out[i]!.itemIds[0] !== out[i - 1]!.itemIds[0]) continue;
    const j = out.findIndex(
      (e, k) => k > i && e.itemIds[0] !== out[i - 1]!.itemIds[0] && e.itemIds[0] !== out[i + 1]?.itemIds[0],
    );
    if (j > 0) [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** A set as a session: three cards, quick checks on those three, the other
 *  three the same way, then every drill type across all six. `cards: false`
 *  is the quiz alone (testing out of a set). */
export function setPack(w: World, index: number, seed: Seed, opts: { cards?: boolean } = {}): Pack | null {
  const set = pathSets(w)[index];
  if (!set) return null;
  const cards = opts.cards ?? true;
  const exercises: Exercise[] = [];
  for (let i = 0; i < set.length; i += 3) {
    const half = set.slice(i, i + 3);
    if (cards) for (const r of half) exercises.push(radicalCard(w, r));
    exercises.push(...spread(drills(w, half, ["gm", "in"], seed), mix(seed, 20 + i)));
  }
  exercises.push(...spread(drills(w, set, ["mg", "vb", "has", "area"], seed), mix(seed, 30)));
  return drillPack(`Radicals · set ${index + 1} · ${set.map((r) => r.c).join(" ")}`, exercises);
}

/** One radical: its card, then every drill it supports. */
export function onePack(w: World, n: number, seed: Seed): Pack | null {
  const r = w.byN.get(n);
  if (!r) return null;
  const kinds: DrillKind[] = ["gm", "in", "vb", "mg", "has", "area"];
  return drillPack(`Radical ${r.c} ${r.meaning}`, [radicalCard(w, r), ...drills(w, [r], kinds, seed)]);
}

/** Mixed practice over radicals already met: two different drills each. */
export function practicePack(w: World, ns: number[], seed: Seed): Pack | null {
  const rads = ns.map((n) => w.byN.get(n)).filter((r): r is Rad => r !== undefined);
  if (rads.length === 0) return null;
  const exercises: Exercise[] = [];
  for (const r of rads) {
    const kinds = shuffle<DrillKind>(["gm", "mg", "vb", "in", "has", "area"], mix(seed, r.n));
    let made = 0;
    for (const kind of kinds) {
      if (made >= 2) break;
      const e = drill(w, r, kind, seed);
      if (e) {
        exercises.push(e);
        made++;
      }
    }
  }
  return drillPack(`Radicals · practice · ${rads.length}`, spread(exercises, mix(seed, 40)));
}

// ---------- routes ----------

export const radicals = new Hono<AppEnv>();

// The lexicon only changes when the database is reseeded; mastery is always read fresh.
let cache: { at: number; world: World } | null = null;
const CACHE_MS = 5 * 60_000;

function jsonOr<T>(text: string | null, fallback: T): T {
  if (!text) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

async function loadWorld(env: Env): Promise<World> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.world;
  const [rads, rows, shape, words] = await Promise.all([
    env.DB.prepare("SELECT id, trad, pinyin, zhuyin, gloss, data FROM items WHERE kind = 'radical'").all<{
      id: number;
      trad: string;
      pinyin: string | null;
      zhuyin: string | null;
      gloss: string | null;
      data: string | null;
    }>(),
    env.DB.prepare(
      `SELECT id, kind, trad, pinyin, zhuyin, gloss,
              json_extract(data, '$.radical') radical,
              json_extract(data, '$.tocflBand') band,
              json_extract(data, '$.parts') parts,
              json_extract(data, '$.senses') senses
       FROM items WHERE kind IN ('char', 'component') ORDER BY id`,
    ).all<Omit<CharRow, "parts" | "senses"> & { parts: string | null; senses: string | null }>(),
    env.DB.prepare(
      `SELECT c.trad c, k.trad k FROM item_components ic
       JOIN items c ON c.id = ic.char_item_id JOIN items k ON k.id = ic.component_item_id`,
    ).all<{ c: string; k: string }>(),
    env.DB.prepare(
      `SELECT trad, gloss, json_extract(data, '$.rank') rank
       FROM items WHERE kind = 'word' AND length(trad) > 1 ORDER BY id`,
    ).all<WordRow>(),
  ]);
  const world = makeWorld(
    rads.results.map((r) => ({ ...r, data: parseData<ItemData>(r) })),
    rows.results.map((r) => ({
      ...r,
      parts: jsonOr<CharRow["parts"]>(r.parts, []),
      senses: jsonOr<string[] | null>(r.senses, null),
    })),
    shape.results,
    words.results,
  );
  cache = { at: Date.now(), world };
  return world;
}

/** 0 not met · 1 met, still learning · 2 known (FSRS Review state). */
type Learned = 0 | 1 | 2;
type Mastery = { state: Learned; due: boolean; dueAt: number | null; last: number | null };

async function loadMastery(env: UEnv): Promise<Map<number, Mastery>> {
  const rows = await env.DB.prepare(
    `SELECT item_id id, json_extract(state, '$.state') s, due_at dueAt, last_review_at last
     FROM mastery WHERE user_id = ?3 AND item_id BETWEEN ?1 AND ?2 AND COALESCE(source, '') != 'skipped'`,
  )
    .bind(RADICAL_ID + 1, RADICAL_ID + 214, env.uid)
    .all<{ id: number; s: number | null; dueAt: number | null; last: number | null }>();
  const now = Math.floor(Date.now() / 1000);
  return new Map(
    rows.results.map((r) => [
      r.id - RADICAL_ID,
      { state: r.s === 2 ? 2 : 1, due: r.dueAt !== null && r.dueAt <= now, dueAt: r.dueAt, last: r.last },
    ]),
  );
}

/** Live examples for the "what is a radical" primer: a character, the form of
 *  its radical, and the part that gives the sound — all read from the data. */
function primer(w: World) {
  const out = [];
  for (const t of ["河", "媽", "語", "花"]) {
    const ch = [...w.chars.values()].flat().find((c) => c.t === t);
    const r = ch ? w.byN.get(ch.radical) : undefined;
    if (!ch || !r) continue;
    out.push({
      char: tokenOfChar(ch),
      form: formIn(ch, r),
      radical: r.c,
      n: r.n,
      meaning: r.meaning,
      sound: soundPart(ch) ?? null,
    });
  }
  return out;
}

// The path, the browser and the progress line in one read.
radicals.get("/", async (c) => {
  const [w, mastery] = await Promise.all([loadWorld(c.env), loadMastery(ue(c))]);
  let known = 0;
  let met = 0;
  let due = 0;
  let covered = 0;
  const list = w.radicals.map((r) => {
    const m = mastery.get(r.n);
    if (m) met++;
    if (m?.state === 2) {
      known++;
      covered += r.count;
    }
    if (m?.due) due++;
    return {
      n: r.n,
      c: r.c,
      variants: r.variants,
      meaning: r.meaning,
      p: r.p ?? null,
      z: r.z ?? null,
      strokes: r.strokes ?? null,
      count: r.count,
      state: (m?.state ?? 0) as Learned,
      due: m?.due ?? false,
    };
  });
  let running = 0;
  const sets = pathSets(w).map((set, index) => {
    const chars = set.reduce((n, r) => n + r.count, 0);
    running += chars;
    return { index, radicals: set.map((r) => r.n), chars, cumulative: running };
  });
  return c.json({ radicals: list, sets, known, met, due, covered, chars: w.total, primer: primer(w) });
});

// A drill pack: ?set=<index>[&cards=0] · ?n=<Kangxi number> · ?practice=1
radicals.get("/pack", async (c) => {
  const w = await loadWorld(c.env);
  const seedParam = Number(c.req.query("seed"));
  const seed = Number.isInteger(seedParam) && seedParam > 0 ? seedParam : randomSeed();
  let pack: Pack | null = null;
  if (c.req.query("set") !== undefined) {
    pack = setPack(w, Number(c.req.query("set")), seed, { cards: c.req.query("cards") !== "0" });
  } else if (c.req.query("n") !== undefined) {
    pack = onePack(w, Number(c.req.query("n")), seed);
  } else if (c.req.query("practice") !== undefined) {
    pack = practicePack(w, await practiceTargets(ue(c)), seed);
    if (!pack) return c.json({ empty: true });
  }
  if (!pack) return c.json({ error: "no such pack" }, 404);
  return c.json({ pack });
});

/** Up to twelve radicals to practise: due first, then the most missed, then
 *  those still being learned, then the ones not seen for longest. */
async function practiceTargets(env: UEnv): Promise<number[]> {
  const [mastery, missed] = await Promise.all([
    loadMastery(env),
    env.DB.prepare(
      "SELECT item_id id, sum(count) n FROM error_bank WHERE user_id = ?3 AND item_id BETWEEN ?1 AND ?2 GROUP BY item_id",
    )
      .bind(RADICAL_ID + 1, RADICAL_ID + 214, env.uid)
      .all<{ id: number; n: number }>(),
  ]);
  const misses = new Map(missed.results.map((r) => [r.id - RADICAL_ID, r.n]));
  return [...mastery.entries()]
    .sort(([an, a], [bn, b]) => {
      if (a.due !== b.due) return a.due ? -1 : 1;
      const miss = (misses.get(bn) ?? 0) - (misses.get(an) ?? 0);
      if (miss !== 0) return miss;
      if (a.state !== b.state) return a.state - b.state;
      return (a.last ?? 0) - (b.last ?? 0) || an - bn;
    })
    .slice(0, 12)
    .map(([n]) => n);
}

// One radical: forms, origin, and the characters filed under it.
radicals.get("/:n", async (c) => {
  const n = Number(c.req.param("n"));
  const [w, mastery] = await Promise.all([loadWorld(c.env), loadMastery(ue(c))]);
  const r = w.byN.get(n);
  if (!r) return c.json({ error: "no such radical" }, 404);
  const m = mastery.get(n);
  return c.json({
    n: r.n,
    id: r.id,
    c: r.c,
    variants: r.variants,
    meaning: r.meaning,
    area: areaOf(r.n) ?? null,
    p: r.p ?? null,
    z: r.z ?? null,
    strokes: r.strokes ?? null,
    term: r.term ?? null,
    hint: r.hint ?? null,
    forms: r.forms ?? null,
    position: positionText(r) ?? null,
    rank: r.rank,
    set: Math.floor(r.rank / PER_SET),
    state: (m?.state ?? 0) as Learned,
    due: m?.due ?? false,
    // Radicals written the same way somewhere (阝: 阜 and 邑).
    twins: [...new Set(r.variants.flatMap((v) => w.owners.get(v) ?? []))]
      .filter((k) => k !== r.n)
      .map((k) => ({ n: k, c: w.byN.get(k)!.c, meaning: w.byN.get(k)!.meaning })),
    chars: (w.chars.get(r.n) ?? []).map((ch) => ({
      id: ch.id,
      t: ch.t,
      p: ch.p ?? null,
      z: ch.z ?? null,
      g: shortGloss(ch.gloss),
      band: ch.band,
      as: ch.as ? shownForm(ch.as) : null,
    })),
  });
});
