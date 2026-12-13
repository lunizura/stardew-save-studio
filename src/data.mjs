// Game data tables (Stardew Valley 1.6). Sources: official wiki + item-ID
// references cross-checked 2026-12-12. Item IDs are qualified "(O)nnn";
// the unqualified form is stored in saves. Quality: 0 normal, 1 silver,
// 2 gold, 4 iridium (no 3).

export const NPCS = [
  ["Abigail","Fall",13,true],["Alex","Summer",13,true],["Caroline","Winter",7,false],
  ["Clint","Winter",26,false],["Demetrius","Summer",19,false],["Dwarf","Summer",22,false],
  ["Elliott","Fall",5,true],["Emily","Spring",27,true],["Evelyn","Winter",20,false],
  ["George","Fall",24,false],["Gus","Summer",8,false],["Haley","Spring",14,true],
  ["Harvey","Winter",14,true],["Jas","Summer",4,false],["Jodi","Fall",11,false],
  ["Kent","Spring",4,false],["Krobus","Winter",1,false],["Leah","Winter",23,true],
  ["Leo","Summer",26,false],["Lewis","Spring",7,false],["Linus","Winter",3,false],
  ["Marnie","Fall",18,false],["Maru","Summer",10,true],["Pam","Spring",18,false],
  ["Penny","Fall",2,true],["Pierre","Spring",26,false],["Robin","Fall",21,false],
  ["Sam","Summer",17,true],["Sandy","Fall",15,false],["Sebastian","Winter",10,true],
  ["Shane","Spring",20,true],["Vincent","Spring",10,false],["Willy","Summer",24,false],
  ["Wizard","Winter",17,false],
].map(([name, birthdaySeason, birthdayDay, marriageCandidate]) =>
  ({ name, birthdaySeason, birthdayDay, marriageCandidate }));

// [qualifiedId, name, category, qualityNormallyOccurs]
export const ITEMS = [
  ["(O)24","Parsnip","crop",true],["(O)188","Green Bean","crop",true],["(O)190","Cauliflower","crop",true],
  ["(O)192","Potato","crop",true],["(O)248","Garlic","crop",true],["(O)250","Kale","crop",true],
  ["(O)400","Strawberry","crop",true],["(O)254","Melon","crop",true],["(O)256","Tomato","crop",true],
  ["(O)258","Blueberry","crop",true],["(O)260","Hot Pepper","crop",true],["(O)266","Red Cabbage","crop",true],
  ["(O)268","Starfruit","crop",true],["(O)270","Corn","crop",true],["(O)272","Eggplant","crop",true],
  ["(O)276","Pumpkin","crop",true],["(O)280","Yam","crop",true],["(O)282","Cranberries","crop",true],
  ["(O)284","Beet","crop",true],["(O)300","Amaranth","crop",true],["(O)398","Grape","crop",true],
  ["(O)454","Ancient Fruit","crop",true],["(O)417","Sweet Gem Berry","crop",true],["(O)832","Pineapple","crop",true],
  ["(O)262","Wheat","crop",true],["(O)304","Hops","crop",true],
  ["(O)613","Apple","fruit",true],["(O)634","Apricot","fruit",true],["(O)635","Orange","fruit",true],
  ["(O)636","Peach","fruit",true],["(O)637","Pomegranate","fruit",true],["(O)638","Cherry","fruit",true],
  ["(O)91","Banana","fruit",true],["(O)834","Mango","fruit",true],
  ["(O)306","Mayonnaise","artisan",true],["(O)307","Duck Mayonnaise","artisan",true],
  ["(O)308","Void Mayonnaise","artisan",false],["(O)340","Honey","artisan",true],
  ["(O)342","Pickles","artisan",false],["(O)344","Jelly","artisan",false],["(O)346","Beer","artisan",true],
  ["(O)348","Wine","artisan",true],["(O)350","Juice","artisan",false],["(O)303","Pale Ale","artisan",true],
  ["(O)459","Mead","artisan",true],["(O)424","Cheese","artisan",true],["(O)426","Goat Cheese","artisan",true],
  ["(O)428","Cloth","artisan",false],["(O)432","Truffle Oil","artisan",false],["(O)395","Coffee","artisan",false],
  ["(O)253","Triple Shot Espresso","artisan",false],["(O)445","Caviar","artisan",false],
  ["(O)388","Wood","resource",false],["(O)390","Stone","resource",false],["(O)709","Hardwood","resource",false],
  ["(O)330","Clay","resource",false],["(O)382","Coal","resource",false],["(O)378","Copper Ore","resource",false],
  ["(O)380","Iron Ore","resource",false],["(O)384","Gold Ore","resource",false],["(O)386","Iridium Ore","resource",false],
  ["(O)909","Radioactive Ore","resource",false],["(O)334","Copper Bar","resource",false],
  ["(O)335","Iron Bar","resource",false],["(O)336","Gold Bar","resource",false],["(O)337","Iridium Bar","resource",false],
  ["(O)910","Radioactive Bar","resource",false],["(O)338","Refined Quartz","resource",false],
  ["(O)92","Sap","resource",false],["(O)771","Fiber","resource",false],["(O)178","Hay","resource",false],
  ["(O)787","Battery Pack","resource",false],
  ["(O)128","Pufferfish","fish",true],["(O)136","Largemouth Bass","fish",true],["(O)138","Rainbow Trout","fish",true],
  ["(O)139","Salmon","fish",true],["(O)140","Walleye","fish",true],["(O)143","Catfish","fish",true],
  ["(O)145","Sunfish","fish",true],["(O)148","Eel","fish",true],["(O)149","Octopus","fish",true],
  ["(O)150","Red Snapper","fish",true],["(O)151","Squid","fish",true],["(O)154","Sea Cucumber","fish",true],
  ["(O)155","Super Cucumber","fish",true],["(O)156","Ghostfish","fish",true],["(O)164","Sandfish","fish",true],
  ["(O)698","Sturgeon","fish",true],["(O)699","Tiger Trout","fish",true],["(O)700","Bullhead","fish",true],
  ["(O)701","Tilapia","fish",true],["(O)702","Chub","fish",true],["(O)706","Shad","fish",true],
  ["(O)708","Halibut","fish",true],["(O)267","Flounder","fish",true],["(O)795","Void Salmon","fish",true],
  ["(O)16","Wild Horseradish","forage",true],["(O)18","Daffodil","forage",true],["(O)20","Leek","forage",true],
  ["(O)22","Dandelion","forage",true],["(O)78","Cave Carrot","forage",true],["(O)88","Coconut","forage",true],
  ["(O)90","Cactus Fruit","forage",true],["(O)396","Spice Berry","forage",true],["(O)399","Spring Onion","forage",true],
  ["(O)404","Common Mushroom","forage",true],["(O)406","Wild Plum","forage",true],["(O)408","Hazelnut","forage",true],
  ["(O)410","Blackberry","forage",true],["(O)412","Winter Root","forage",true],["(O)414","Crystal Fruit","forage",true],
  ["(O)416","Snow Yam","forage",true],["(O)418","Crocus","forage",true],["(O)422","Purple Mushroom","forage",true],
  ["(O)60","Emerald","mineral",false],["(O)64","Ruby","mineral",false],["(O)66","Amethyst","mineral",false],
  ["(O)70","Jade","mineral",false],["(O)72","Diamond","mineral",false],["(O)74","Prismatic Shard","mineral",false],
  ["(O)80","Quartz","mineral",false],["(O)82","Fire Quartz","mineral",false],["(O)84","Frozen Tear","mineral",false],
  ["(O)86","Earth Crystal","mineral",false],["(O)536","Frozen Geode","mineral",false],
  ["(O)537","Magma Geode","mineral",false],["(O)749","Omni Geode","mineral",false],["(O)535","Geode","mineral",false],
  ["(O)194","Fried Egg","food",false],["(O)201","Complete Breakfast","food",false],["(O)206","Pizza","food",false],
  ["(O)212","Salmon Dinner","food",false],["(O)215","Pepper Poppers","food",false],
  ["(O)220","Chocolate Cake","food",false],["(O)226","Spicy Eel","food",false],["(O)228","Maki Roll","food",false],
  ["(O)472","Parsnip Seeds","seed",false],["(O)479","Melon Seeds","seed",false],
  ["(O)481","Blueberry Seeds","seed",false],["(O)486","Starfruit Seeds","seed",false],
  ["(O)490","Pumpkin Seeds","seed",false],["(O)493","Cranberry Seeds","seed",false],
  ["(O)499","Ancient Seeds","seed",false],["(O)745","Strawberry Seeds","seed",false],
  ["(O)347","Rare Seed","seed",false],["(O)770","Mixed Seeds","seed",false],
  ["(O)176","Egg","animal",true],["(O)174","Large Egg","animal",true],["(O)184","Milk","animal",true],
  ["(O)186","Large Milk","animal",true],["(O)436","Goat Milk","animal",true],
  ["(O)438","Large Goat Milk","animal",true],["(O)442","Duck Egg","animal",true],
  ["(O)444","Duck Feather","animal",true],["(O)440","Wool","animal",true],["(O)430","Truffle","animal",true],
  ["(O)446","Rabbit's Foot","animal",true],["(O)447","Aged Roe","artisan",false],["(O)305","Void Egg","animal",false],
  ["(O)766","Slime","monster",false],["(O)767","Bat Wing","monster",false],
  ["(O)768","Solar Essence","monster",false],["(O)769","Void Essence","monster",false],
  ["(O)684","Bug Meat","monster",false],["(O)413","Blue Slime Egg","monster",false],
  ["(O)875","Ectoplasm","monster",false],["(O)876","Prismatic Jelly","monster",false],
  ["(O)166","Treasure Chest","misc",false],["(O)373","Golden Pumpkin","misc",false],
  ["(O)279","Magic Rock Candy","misc",false],["(O)434","Stardrop","misc",false],
  ["(O)797","Pearl","misc",false],["(O)858","Qi Gem","misc",false],["(O)896","Galaxy Soul","misc",false],
  ["(O)872","Fairy Dust","misc",false],["(O)458","Bouquet","misc",false],["(O)460","Mermaid's Pendant","misc",false],
].map(([id, name, category, quality]) => ({ id, name, category, quality }));

export const ITEM_CATEGORIES = [...new Set(ITEMS.map((i) => i.category))];
const ITEM_BY_ID = new Map(ITEMS.map((i) => [i.id, i]));
export const itemById = (id) => ITEM_BY_ID.get(id) || null;

export const BUNDLE_ROOMS = {
  "Crafts Room": ["Spring Foraging Bundle","Summer Foraging Bundle","Fall Foraging Bundle","Winter Foraging Bundle","Construction Bundle","Exotic Foraging Bundle"],
  "Pantry": ["Spring Crops Bundle","Summer Crops Bundle","Fall Crops Bundle","Quality Crops Bundle","Animal Bundle","Artisan Bundle"],
  "Fish Tank": ["River Fish Bundle","Lake Fish Bundle","Ocean Fish Bundle","Night Fishing Bundle","Crab Pot Bundle","Specialty Fish Bundle"],
  "Boiler Room": ["Blacksmith's Bundle","Geologist's Bundle","Adventurer's Bundle"],
  "Bulletin Board": ["Chef's Bundle","Dye Bundle","Field Research Bundle","Fodder Bundle","Enchanter's Bundle"],
  "Vault": ["2,500g Bundle","5,000g Bundle","10,000g Bundle","25,000g Bundle"],
};

// NOTE: names only — NOT in achievement-ID order. Use ACHIEVEMENTS for IDs.
export const ACHIEVEMENT_NAMES = [
  "Greenhorn","Cowpoke","Homesteader","Millionaire","Legend","A Complete Collection",
  "A New Friend","Best Friends","The Beloved Farmer","Cliques","Networking","Popular",
  "Cook","Sous Chef","Gourmet Chef","Moving Up","Living Large","D.I.Y.","Artisan",
  "Craft Master","Fisherman","Ol' Mariner","Master Angler","Mother Catch","Treasure Trove",
  "Gofer","A Big Help","Polyculture","Monoculture","Full Shipment","Prairie King",
  "The Bottom","Local Legend","Joja Co. Member Of The Year","Mystery Of The Stardrops",
  "Full House","Singular Talent","Master Of The Five Ways","Protector Of The Valley",
  "Fector's Challenge","A Distant Shore","Well-Read","Two Thumbs Up","Blue Ribbon",
  "An Unforgettable Soup","Good Neighbors","Danger In The Deep","Infinite Power","Perfection",
];

// Profession IDs verified against wiki Skills page. Level-10 choice is
// locked to the level-5 branch (parent).
export const PROFESSIONS = [
  { id: 0, name: "Rancher", skill: "farming", level: 5, desc: "Animal products worth 20% more." },
  { id: 1, name: "Tiller", skill: "farming", level: 5, desc: "Crops worth 10% more." },
  { id: 2, name: "Coopmaster", skill: "farming", level: 10, parent: 0, desc: "Befriend coop animals quicker; incubation halved." },
  { id: 3, name: "Shepherd", skill: "farming", level: 10, parent: 0, desc: "Befriend barn animals quicker; sheep produce wool faster." },
  { id: 4, name: "Artisan", skill: "farming", level: 10, parent: 1, desc: "Artisan goods worth 40% more." },
  { id: 5, name: "Agriculturist", skill: "farming", level: 10, parent: 1, desc: "All crops grow 10% faster." },
  { id: 6, name: "Fisher", skill: "fishing", level: 5, desc: "Fish worth 25% more." },
  { id: 7, name: "Trapper", skill: "fishing", level: 5, desc: "Resources to craft crab pots reduced." },
  { id: 8, name: "Angler", skill: "fishing", level: 10, parent: 6, desc: "Fish worth 50% more." },
  { id: 9, name: "Pirate", skill: "fishing", level: 10, parent: 6, desc: "Double chance to find treasure while fishing." },
  { id: 10, name: "Mariner", skill: "fishing", level: 10, parent: 7, desc: "Crab pots no longer produce junk." },
  { id: 11, name: "Luremaster", skill: "fishing", level: 10, parent: 7, desc: "Crab pots no longer need bait." },
  { id: 12, name: "Forester", skill: "foraging", level: 5, desc: "Gain 25% more wood." },
  { id: 13, name: "Gatherer", skill: "foraging", level: 5, desc: "Chance for double harvest of foraged items." },
  { id: 14, name: "Lumberjack", skill: "foraging", level: 10, parent: 12, desc: "All trees have a chance to drop hardwood." },
  { id: 15, name: "Tapper", skill: "foraging", level: 10, parent: 12, desc: "Syrups worth 25% more." },
  { id: 16, name: "Botanist", skill: "foraging", level: 10, parent: 13, desc: "Foraged items are always iridium quality." },
  { id: 17, name: "Tracker", skill: "foraging", level: 10, parent: 13, desc: "Locations of forageable items revealed." },
  { id: 18, name: "Miner", skill: "mining", level: 5, desc: "+1 ore per vein." },
  { id: 19, name: "Geologist", skill: "mining", level: 5, desc: "Chance for gems to appear in pairs." },
  { id: 20, name: "Blacksmith", skill: "mining", level: 10, parent: 18, desc: "Metal bars worth 50% more." },
  { id: 21, name: "Prospector", skill: "mining", level: 10, parent: 18, desc: "Coal find doubled." },
  { id: 22, name: "Excavator", skill: "mining", level: 10, parent: 19, desc: "Chance to find geodes doubled." },
  { id: 23, name: "Gemologist", skill: "mining", level: 10, parent: 19, desc: "Gems worth 30% more." },
  { id: 24, name: "Fighter", skill: "combat", level: 5, desc: "All attacks deal 10% more damage. +15 HP." },
  { id: 25, name: "Scout", skill: "combat", level: 5, desc: "Critical strike chance increased by 50%." },
  { id: 26, name: "Brute", skill: "combat", level: 10, parent: 24, desc: "Deal 15% more damage. +25 HP." },
  { id: 27, name: "Defender", skill: "combat", level: 10, parent: 24, desc: "+25 HP." },
  { id: 28, name: "Acrobat", skill: "combat", level: 10, parent: 25, desc: "Cooldown on special moves cut in half." },
  { id: 29, name: "Desperado", skill: "combat", level: 10, parent: 25, desc: "Critical strikes are deadlier." },
];
const PROFESSION_BY_ID = new Map(PROFESSIONS.map((p) => [p.id, p]));
export const professionById = (id) => PROFESSION_BY_ID.get(id) || null;

// ---- v2 tables ----
// Category codes written into synthesized/cloned Object nodes. The game
// derives most per-item fields from Data/Objects on load; these keep the
// serialized node plausible. Mapping is by catalog category (approximate
// for a few items, e.g. fruit crops).
export const CATEGORY_CODES = {
  crop: -75, fruit: -79, artisan: -26, resource: -16, fish: -4, forage: -81,
  mineral: -12, food: -7, seed: -74, animal: -5, monster: -28, misc: -2, ring: -96,
};

// Rings are (O) objects (verified object-ID list). Combined Ring is a
// container item — excluded from the add catalog (special save format).
export const RINGS = [
  ["(O)516","Small Glow Ring"],["(O)517","Glow Ring"],["(O)518","Small Magnet Ring"],
  ["(O)519","Magnet Ring"],["(O)520","Slime Charmer Ring"],["(O)521","Warrior Ring"],
  ["(O)522","Vampire Ring"],["(O)523","Savage Ring"],["(O)524","Ring of Yoba"],
  ["(O)525","Sturdy Ring"],["(O)526","Burglar's Ring"],["(O)527","Iridium Band"],
  ["(O)528","Jukebox Ring"],["(O)529","Amethyst Ring"],["(O)530","Topaz Ring"],
  ["(O)531","Aquamarine Ring"],["(O)532","Jade Ring"],["(O)533","Emerald Ring"],
  ["(O)534","Ruby Ring"],["(O)801","Wedding Ring"],["(O)810","Crabshell Ring"],
  ["(O)811","Napalm Ring"],["(O)839","Thorns Ring"],["(O)859","Lucky Ring"],
  ["(O)860","Hot Java Ring"],["(O)861","Protection Ring"],["(O)862","Soul Sapper Ring"],
  ["(O)863","Phoenix Ring"],["(O)887","Immunity Band"],["(O)888","Glowstone Ring"],
].map(([id, name]) => ({ id, name, category: "ring", quality: false, kind: "object" }));

// Equipment: added by cloning an existing node of the same xsi:type from
// the save (never synthesized from scratch — tool/weapon node shapes carry
// class-specific fields). IDs: tools follow the verified 1.6 pattern
// (T)[Copper|Iron|Gold|Iridium]<Tool> (wiki Modding:Tools examples:
// (T)GoldAxe, (T)IridiumAxe; base (T)Axe). Weapons from secondary ID lists
// cross-checked with wiki names — flagged unverified in UI.
const TOOL_BASES = [["Hoe","Hoe"],["Pickaxe","Pickaxe"],["Axe","Axe"],["WateringCan","Watering Can"]];
export const TOOLS = [
  ...TOOL_BASES.flatMap(([base, label]) => [
    { id: `(T)${base}`, name: label },
    { id: `(T)Copper${base}`, name: `Copper ${label}` },
    { id: `(T)Iron${base}`, name: `Steel ${label}` },
    { id: `(T)Gold${base}`, name: `Gold ${label}` },
    { id: `(T)Iridium${base}`, name: `Iridium ${label}` },
  ]),
  { id: "(T)IridiumRod", name: "Iridium Rod" },
  { id: "(T)MilkPail", name: "Milk Pail" },
  { id: "(T)Shears", name: "Shears" },
  { id: "(T)Pan", name: "Copper Pan" },
].map((t) => ({ ...t, category: "tool", quality: false, kind: "tool", xmlType: t.id.includes("Rod") ? "FishingRod" : t.id.replace("(T)", "").replace(/^(Copper|Iron|Gold|Iridium)/, "") }));

export const WEAPONS = [
  { id: "(W)0", name: "Rusty Sword" },
  { id: "(W)2", name: "Galaxy Dagger" },
  { id: "(W)3", name: "Galaxy Hammer" },
  { id: "(W)4", name: "Galaxy Sword" },
  { id: "(W)62", name: "Infinity Blade" },
].map((w) => ({ ...w, category: "weapon", quality: false, kind: "weapon", xmlType: "MeleeWeapon", unverified: true }));

// Limited hats/boots: full ID tables could not be verified from public
// sources, so only cross-checked examples are offered, flagged unverified
// and added by cloning an existing Hat/Boots node.
export const HATS = [
  { id: "(H)0", name: "Cowboy Hat" },
  { id: "(H)1", name: "Bowler Hat" },
].map((h) => ({ ...h, category: "hat", quality: false, kind: "hat", xmlType: "Hat", unverified: true }));
export const BOOTS = [
  { id: "(B)504", name: "Sneakers" },
].map((b) => ({ ...b, category: "boots", quality: false, kind: "boots", xmlType: "Boots", unverified: true }));

export const EQUIPMENT = [...RINGS, ...TOOLS, ...WEAPONS, ...HATS, ...BOOTS];
export const CATALOG = [...ITEMS.map((i) => ({ ...i, kind: "object" })), ...EQUIPMENT];
const CATALOG_BY_ID = new Map(CATALOG.map((i) => [i.id, i]));
export const catalogById = (id) => CATALOG_BY_ID.get(id) || null;
export const CATALOG_CATEGORIES = [...new Set(CATALOG.map((i) => i.category))];

// Achievement ID -> name, verified table (stardew.gs game-data database;
// Full Shipment=34 cross-checked against wiki migration docs). IDs not in
// this table (8,10,14,23,33,43,45+) are preserved untouched — their names
// could not be verified from public sources, so they are not guessed.
export const ACHIEVEMENTS = {
  0:"Greenhorn",1:"Cowpoke",2:"Homesteader",3:"Millionaire",4:"Legend",
  5:"A Complete Collection",6:"A New Friend",7:"Best Friends",9:"The Beloved Farmer",
  11:"Cliques",12:"Networking",13:"Popular",15:"Cook",16:"Sous Chef",17:"Gourmet Chef",
  18:"Moving Up",19:"Living Large",20:"D.I.Y.",21:"Artisan",22:"Craft Master",
  24:"Fisherman",25:"Ol' Mariner",26:"Master Angler",27:"Mother Catch",28:"Treasure Trove",
  29:"Gofer",30:"A Big Help",31:"Polyculture",32:"Monoculture",34:"Full Shipment",
  35:"Well-Read",36:"Two Thumbs Up",37:"Blue Ribbon",38:"An Unforgettable Soup",
  39:"Good Neighbors",40:"A Distant Shore",41:"Danger In The Deep",42:"Infinite Power",
  44:"Perfection",
};

// Recipe name keys as stored in <cookingRecipes>/<craftingRecipes>.
// Cooking: 81 (1.6.15). Crafting: 149 Perfection-counted (Wedding Ring
// excluded). Wild-seed recipes are keyed "Wild Seeds (Sp)" etc.
export const COOKING_RECIPES = ["Algae Soup","Artichoke Dip","Autumn's Bounty","Baked Fish","Banana Pudding","Bean Hotpot","Blackberry Cobbler","Blueberry Tart","Bread","Bruschetta","Carp Surprise","Cheese Cauliflower","Chocolate Cake","Chowder","Coleslaw","Complete Breakfast","Cookie","Crab Cakes","Cranberry Candy","Cranberry Sauce","Crispy Bass","Dish O' The Sea","Eggplant Parmesan","Escargot","Farmer's Lunch","Fiddlehead Risotto","Fish Stew","Fish Taco","Fried Calamari","Fried Eel","Fried Egg","Fried Mushroom","Fruit Salad","Ginger Ale","Glazed Yams","Hashbrowns","Ice Cream","Lobster Bisque","Lucky Lunch","Maki Roll","Mango Sticky Rice","Maple Bar","Miner's Treat","Moss Soup","Omelet","Pale Broth","Pancakes","Parsnip Soup","Pepper Poppers","Pink Cake","Pizza","Plum Pudding","Poi","Poppyseed Muffin","Pumpkin Pie","Pumpkin Soup","Radish Salad","Red Plate","Rhubarb Pie","Rice Pudding","Roasted Hazelnuts","Roots Platter","Salad","Salmon Dinner","Sashimi","Seafoam Pudding","Shrimp Cocktail","Spaghetti","Spicy Eel","Squid Ink Ravioli","Stir Fry","Strange Bun","Stuffing","Super Meal","Survival Burger","Tom Kha Soup","Tortilla","Triple Shot Espresso","Tropical Curry","Trout Soup","Vegetable Medley"];
export const CRAFTING_RECIPES = ["Bee House","Cask","Cheese Press","Dehydrator","Fish Smoker","Keg","Loom","Mayonnaise Machine","Oil Maker","Preserves Jar","Bomb","Cherry Bomb","Mega Bomb","Fairy Dust","Monster Musk","Rain Totem","Treasure Totem","Warp Totem: Beach","Warp Totem: Desert","Warp Totem: Farm","Warp Totem: Island","Warp Totem: Mountains","Brick Floor","Cobblestone Path","Crystal Floor","Crystal Path","Gravel Path","Rustic Plank Floor","Stepping Stone Path","Stone Floor","Stone Walkway Floor","Straw Floor","Weathered Floor","Wood Floor","Wood Path","Bug Steak","Field Snack","Life Elixir","Oil of Garlic","Gate","Hardwood Fence","Iron Fence","Stone Fence","Wood Fence","Basic Fertilizer","Basic Retaining Soil","Deluxe Fertilizer","Deluxe Retaining Soil","Deluxe Speed-Gro","Hyper Speed-Gro","Quality Fertilizer","Quality Retaining Soil","Speed-Gro","Tree Fertilizer","Bait","Barbed Hook","Challenge Bait","Cork Bobber","Crab Pot","Deluxe Bait","Dressed Spinner","Magic Bait","Magnet","Quality Bobber","Sonar Bobber","Spinner","Trap Bobber","Treasure Hunter","Wild Bait","Drum Block","Flute Block","Tub o' Flowers","Wicked Statue","Barrel Brazier","Campfire","Carved Brazier","Gold Brazier","Iron Lamp-post","Jack-O-Lantern","Marble Brazier","Skull Brazier","Stone Brazier","Stump Brazier","Torch","Wood Lamp-post","Wooden Brazier","Anvil","Cookout Kit","Deluxe Scarecrow","Explosive Ammo","Farm Computer","Garden Pot","Hopper","Mini-Forge","Mini-Jukebox","Mini-Obelisk","Scarecrow","Staircase","Statue Of Blessings","Statue Of The Dwarf King","Tent Kit","Transmute (Au)","Transmute (Fe)","Bait Maker","Bone Mill","Charcoal Kiln","Crystalarium","Deluxe Worm Bin","Furnace","Geode Crusher","Heavy Furnace","Heavy Tapper","Lightning Rod","Mushroom Log","Ostrich Incubator","Recycling Machine","Seed Maker","Slime Egg-Press","Slime Incubator","Solar Panel","Tapper","Worm Bin","Glowstone Ring","Iridium Band","Ring of Yoba","Sturdy Ring","Thorns Ring","Warrior Ring","Ancient Seeds","Blue Grass Starter","Wild Seeds (Fa)","Fiber Seeds","Grass Starter","Mystic Tree Seed","Wild Seeds (Sp)","Wild Seeds (Su)","Tea Sapling","Wild Seeds (Wi)","Dark Sign","Stone Sign","Text Sign","Wood Sign","Iridium Sprinkler","Quality Sprinkler","Sprinkler","Big Chest","Big Stone Chest","Chest","Stone Chest"];

// Wallet / Special Items & Powers boolean fields on Farmer. Field names
// are the long-standing save element names; editor only toggles fields
// already present or creates them on explicit user action.
export const WALLET_ITEMS = [
  ["hasRustyKey","Rusty Key"],["hasClubCard","Club Card"],["hasSpecialCharm","Special Charm"],
  ["hasSkullKey","Skull Key"],["hasTownKey","Key To The Town"],["hasDarkTalisman","Dark Talisman"],
  ["hasMagicInk","Magic Ink"],["canUnderstandDwarves","Dwarvish Translation Guide"],
  ["hasMagnifyingGlass","Magnifying Glass"],["hasForestMagic","Forest Magic"],
  ["bearsKnowledge","Bear's Knowledge"],["springOnionMastery","Spring Onion Mastery"],
].map(([field, name]) => ({ field, name }));

// Fallback bundle index -> room (bundleData in the save is authoritative
// when present). Indices have real gaps (12, 18, 27-30 unused).
export const BUNDLE_INDEX_ROOMS = [
  [0,5,"Pantry"],[6,11,"Fish Tank"],[13,17,"Crafts Room"],[19,19,"Crafts Room"],
  [20,22,"Boiler Room"],[23,26,"Vault"],[31,35,"Bulletin Board"],[36,36,"Abandoned JojaMart"],
];
export function bundleRoomForIndex(id) {
  const n = Number(id);
  for (const [lo, hi, room] of BUNDLE_INDEX_ROOMS) if (n >= lo && n <= hi) return room;
  return "Unknown";
}
