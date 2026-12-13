// Synthetic sample save so people can try the editor without a real file.
// Structurally faithful to a 1.6 save for every field the editor touches,
// plus unknown/modded-looking nodes to prove round-trip preservation.
// v2 sample includes farmhand + cabin, appearance, wallet, collections,
// recipes, equipment, horse/child, bundleData with real bundle indices,
// and locationWeather (Default + Island).

function item(name, id, stack, quality, category, price) {
  return `<Item xsi:type="Object"><category>${category}</category><hasBeenInInventory>true</hasBeenInInventory><name>${name}</name><parentSheetIndex>${id}</parentSheetIndex><itemId>${id}</itemId><specialItem>false</specialItem><isRecipe>false</isRecipe><quality>${quality}</quality><Stack>${stack}</Stack><stack>${stack}</stack><price>${price}</price><edibility>-300</edibility><bigCraftable>false</bigCraftable><setNull>false</setNull><destroy>false</destroy><tileLocation><X>0</X><Y>0</Y></tileLocation><preserve>None</preserve><preservedParentSheetIndex>-1</preservedParentSheetIndex></Item>`;
}
function equipment(type, name, id, extra = "") {
  return `<Item xsi:type="${type}"><name>${name}</name><itemId>${id}</itemId><parentSheetIndex>${/^\d+$/.test(id) ? id : 0}</parentSheetIndex><Stack>1</Stack><stack>1</stack><quality>0</quality>${extra}</Item>`;
}
const NIL = `<Item xsi:nil="true" />`;

function friendship(name, points, status = "Friendly") {
  return `<item><key><string>${name}</string></key><value><Friendship><Points>${points}</Points><GiftsThisWeek>1</GiftsThisWeek><TalkedToToday>false</TalkedToToday><GiftsToday>0</GiftsToday><Status>${status}</Status></Friendship></value></item>`;
}
function dictInt(entries) {
  return entries.map(([k, v]) => `<item><key><int>${k}</int></key><value><int>${v}</int></value></item>`).join("");
}
function dictStr(entries) {
  return entries.map(([k, v]) => `<item><key><string>${k}</string></key><value><int>${v}</int></value></item>`).join("");
}
function color(r, g, b, a = 255) {
  const packed = ((a << 24) | (b << 16) | (g << 8) | r) | 0;
  return `<R>${r}</R><G>${g}</G><B>${b}</B><A>${a}</A><PackedValue>${packed}</PackedValue>`;
}

// [index, room, name, reward, requirements "id count quality ...", needed?]
const BUNDLES = [
  [0,"Pantry","Spring Crops Bundle","BO 465 20","24 1 0 188 1 0 190 1 0 192 1 0"],
  [1,"Pantry","Summer Crops Bundle","BO 621 1","254 1 0 256 1 0 258 1 0 260 1 0"],
  [2,"Pantry","Fall Crops Bundle","BO 10 1","266 1 0 268 1 0 270 1 0 276 1 0"],
  [3,"Pantry","Quality Crops Bundle","BO 15 1","24 5 2 254 5 2 276 5 2 270 5 2",3],
  [4,"Pantry","Animal Bundle","BO 9 1","176 1 2 174 1 2 184 1 2 186 1 2 440 1 0 442 1 0",5],
  [5,"Pantry","Artisan Bundle","BO 16 1","432 1 0 428 1 0 424 1 0 426 1 0 340 1 0 344 1 0",6],
  [6,"Fish Tank","River Fish Bundle","BO 703 30","145 1 0 143 1 0 706 1 0 699 1 0"],
  [7,"Fish Tank","Lake Fish Bundle","BO 687 1","136 1 0 138 1 0 700 1 0 698 1 0"],
  [8,"Fish Tank","Ocean Fish Bundle","BO 690 5","150 1 0 701 1 0 708 1 0"],
  [9,"Fish Tank","Night Fishing Bundle","BO 371 1","148 1 0 151 1 0 267 1 0"],
  [10,"Fish Tank","Crab Pot Bundle","BO 710 3","372 1 0 718 1 0 720 1 0 721 1 0 722 1 0",5],
  [11,"Fish Tank","Specialty Fish Bundle","BO 126 5","128 1 0 155 1 0 164 1 0 795 1 0"],
  [13,"Crafts Room","Spring Foraging Bundle","BO 497 30","16 1 0 18 1 0 20 1 0 22 1 0"],
  [14,"Crafts Room","Summer Foraging Bundle","BO 498 30","398 1 0 396 1 0 402 1 0"],
  [15,"Crafts Room","Fall Foraging Bundle","BO 499 30","404 1 0 406 1 0 408 1 0 410 1 0"],
  [16,"Crafts Room","Winter Foraging Bundle","BO 499 30","412 1 0 414 1 0 416 1 0 418 1 0"],
  [17,"Crafts Room","Construction Bundle","BO 127 1","388 99 0 390 99 0 709 10 0"],
  [19,"Crafts Room","Exotic Foraging Bundle","BO 499 5","88 1 0 90 1 0 78 1 0 422 1 0 724 1 0",5],
  [20,"Boiler Room","Blacksmith's Bundle","BO 21 1","334 1 0 335 1 0 336 1 0"],
  [21,"Boiler Room","Geologist's Bundle","BO 535 5","80 1 0 86 1 0 84 1 0 82 1 0"],
  [22,"Boiler Room","Adventurer's Bundle","BO 371 1","766 99 0 767 10 0 768 1 0 769 1 0",2],
  [23,"Vault","2,500g Bundle","BO 347 1","-1 2500 2500"],
  [24,"Vault","5,000g Bundle","BO 347 1","-1 5000 5000"],
  [25,"Vault","10,000g Bundle","BO 347 1","-1 10000 10000"],
  [26,"Vault","25,000g Bundle","BO 347 1","-1 25000 25000"],
  [31,"Bulletin Board","Chef's Bundle","BO 220 3","724 1 0 422 1 0 430 1 0 376 1 0 228 1 0 395 1 0"],
  [32,"Bulletin Board","Dye Bundle","BO 413 1","420 1 0 397 1 0 266 1 0 444 1 0 62 1 0 535 1 0"],
  [33,"Bulletin Board","Field Research Bundle","BO 535 1","422 1 0 392 1 0 702 1 0 536 1 0"],
  [34,"Bulletin Board","Fodder Bundle","BO 104 1","262 10 0 178 10 0 613 3 0"],
  [35,"Bulletin Board","Enchanter's Bundle","BO 805 5","725 1 0 446 1 0 637 1 0 348 1 0"],
];
const BUNDLE_COLORS = { Pantry: 0, "Fish Tank": 1, "Crafts Room": 2, "Boiler Room": 3, Vault: 4, "Bulletin Board": 5 };

export function generateSampleSave() {
  const inventory = [
    item("Parsnip", 24, 15, 2, -75, 35),
    item("Wood", 388, 342, 0, -16, 2),
    item("Stone", 390, 128, 0, -16, 2),
    item("Diamond", 72, 3, 0, -2, 750),
    item("Strawberry", 400, 24, 4, -79, 120),
    item("Coffee", 395, 8, 0, -26, 150),
    NIL, NIL, NIL, NIL, NIL, NIL,
    item("Iridium Bar", 337, 5, 0, -15, 1000),
    item("Ancient Fruit", 454, 2, 1, -79, 550),
    equipment("Axe", "Steel Axe", "IronAxe", "<upgradeLevel>2</upgradeLevel>"),
    equipment("MeleeWeapon", "Galaxy Sword", "4", "<minDamage>60</minDamage><maxDamage>80</maxDamage>"),
    equipment("Hat", "Cowboy Hat", "0"),
    equipment("Boots", "Sneakers", "504", "<defenseBonus>1</defenseBonus>"),
    item("Iridium Band", 527, 1, 0, -96, 0),
    NIL, NIL, NIL, NIL, NIL,
  ].join("");
  const friendships = [
    friendship("Abigail", 1750), friendship("Sebastian", 1250),
    friendship("Leah", 2000, "Dating"), friendship("Robin", 750),
    friendship("Pierre", 500), friendship("Willy", 1000),
    friendship("Linus", 1500), friendship("Marnie", 250),
  ].join("");
  const bundleEntries = BUNDLES.map(([idx, , , , req, needed], order) => {
    const slots = req.trim().split(/\s+/).length / 3;
    const need = needed ?? slots;
    const donated = order < 11 ? need : (order < 16 ? 1 : 0);
    const bools = Array.from({ length: slots }, (_, j) => `<boolean>${j < donated}</boolean>`).join("");
    return `<item><key><int>${idx}</int></key><value><ArrayOfBoolean>${bools}</ArrayOfBoolean></value></item>`;
  }).join("");
  const bundleData = BUNDLES.map(([idx, room, name, reward, req, needed]) => {
    const value = `${name}/${reward}/${req}/${BUNDLE_COLORS[room]}${needed !== undefined ? `/${needed}` : ""}`;
    return `<item><key><string>${room}/${idx}</string></key><value><string>${value}</string></value></item>`;
  }).join("");

  const appearance = `<hair>6</hair><skin>2</skin><accessory>-1</accessory><facialHair>-1</facialHair><shirt>10</shirt><pants>0</pants><isMale>false</isMale><hairstyleColor>${color(90, 50, 30)}</hairstyleColor><pantsColor>${color(60, 80, 140)}</pantsColor><newEyeColor>${color(40, 90, 60)}</newEyeColor>`;
  const wallet = `<hasRustyKey>true</hasRustyKey><hasClubCard>false</hasClubCard><hasSpecialCharm>true</hasSpecialCharm><hasSkullKey>true</hasSkullKey><hasTownKey>false</hasTownKey><hasDarkTalisman>false</hasDarkTalisman><hasMagicInk>false</hasMagicInk><canUnderstandDwarves>true</canUnderstandDwarves><hasMagnifyingGlass>true</hasMagnifyingGlass><hasForestMagic>true</hasForestMagic><bearsKnowledge>false</bearsKnowledge><springOnionMastery>false</springOnionMastery>`;
  const collections = `<basicShipped>${dictInt([[24, 120], [400, 64], [388, 900]])}</basicShipped>`
    + `<mineralsFound>${dictInt([[72, 3], [80, 40]])}</mineralsFound>`
    + `<archaeologyFound>${dictInt([[96, 1], [97, 2]])}</archaeologyFound>`
    + `<fishCaught><item><key><int>136</int></key><value><ArrayOfInt><int>14</int><int>28</int></ArrayOfInt></value></item><item><key><int>138</int></key><value><ArrayOfInt><int>9</int><int>22</int></ArrayOfInt></value></item></fishCaught>`
    + `<cookingRecipes>${dictStr([["Fried Egg", 12], ["Salad", 3], ["Complete Breakfast", 1]])}</cookingRecipes>`
    + `<craftingRecipes>${dictStr([["Chest", 8], ["Torch", 40], ["Sprinkler", 0]])}</craftingRecipes>`
    + `<recipesCooked>${dictInt([[194, 12], [201, 1]])}</recipesCooked>`;

  const farmhand = `<Farmer><name>Alex</name><farmName>Studio</farmName><favoriteThing>gridball</favoriteThing><money>45230</money><totalMoneyEarned>182450</totalMoneyEarned><health>100</health><maxHealth>100</maxHealth><stamina>270</stamina><maxStamina>270</maxStamina><dailyLuck>0.045</dailyLuck><farmingLevel>5</farmingLevel><fishingLevel>2</fishingLevel><foragingLevel>2</foragingLevel><miningLevel>1</miningLevel><combatLevel>2</combatLevel><luckLevel>0</luckLevel><experiencePoints><int>2200</int><int>400</int><int>400</int><int>100</int><int>400</int><int>0</int></experiencePoints><professions><int>1</int></professions><maxItems>12</maxItems><items>${item("Parsnip", 24, 5, 0, -75, 35)}${NIL.repeat(11)}</items><friendshipData>${friendship("Haley", 500)}</friendshipData><questLog /><achievements><int>0</int></achievements><name>Alex</name><houseUpgradeLevel>0</houseUpgradeLevel><spouse xsi:nil="true" /><UniqueMultiplayerID>987654321</UniqueMultiplayerID><userID>sample-user</userID><homeLocation>Cabin</homeLocation><hair>12</hair><skin>1</skin><accessory>-1</accessory><facialHair>-1</facialHair><shirt>4</shirt><pants>1</pants><isMale>true</isMale><hairstyleColor>${color(30, 30, 30)}</hairstyleColor><pantsColor>${color(90, 90, 90)}</pantsColor><newEyeColor>${color(80, 60, 40)}</newEyeColor></Farmer>`;

  return `<?xml version="1.0" encoding="utf-8"?><SaveGame xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema"><player><name>Robin</name><farmName>Studio</farmName><favoriteThing>starfruit</favoriteThing><money>45230</money><totalMoneyEarned>182450</totalMoneyEarned><health>110</health><maxHealth>110</maxHealth><stamina>270</stamina><maxStamina>270</maxStamina><dailyLuck>0.045</dailyLuck><farmingLevel>7</farmingLevel><fishingLevel>5</fishingLevel><foragingLevel>6</foragingLevel><miningLevel>8</miningLevel><combatLevel>4</combatLevel><luckLevel>0</luckLevel><experiencePoints><int>4900</int><int>2200</int><int>3400</int><int>7100</int><int>1400</int><int>0</int></experiencePoints><professions><int>1</int><int>6</int><int>13</int><int>18</int></professions><maxItems>24</maxItems><items>${inventory}</items><friendshipData>${friendships}</friendshipData><questLog><Quest xsi:type="ItemDeliveryQuest"><_currentObjective>Bring Jodi a cauliflower.</_currentObjective><_questDescription>Jodi needs a cauliflower for a recipe she is trying out.</_questDescription><_questTitle>Jodi's Request</_questTitle><rewardDescription>-1</rewardDescription><accepted>true</accepted><completed>false</completed><dailyQuest>true</dailyQuest><showNew>false</showNew><canBeCancelled>true</canBeCancelled><destroy>false</destroy><id>101</id><moneyReward>350</moneyReward><questType>3</questType><daysLeft>1</daysLeft><nextQuests><int>-1</int></nextQuests><questTitle>Jodi's Request</questTitle><target>Jodi</target><item>190</item><number>1</number></Quest><Quest xsi:type="Quest"><_currentObjective>Reach level 40 in the mines.</_currentObjective><_questDescription>The Adventurer's Guild wants proof you can handle the deeper levels.</_questDescription><_questTitle>Deeper In The Mine</_questTitle><accepted>true</accepted><completed>false</completed><dailyQuest>false</dailyQuest><canBeCancelled>false</canBeCancelled><destroy>false</destroy><id>18</id><moneyReward>0</moneyReward><questType>2</questType><daysLeft>0</daysLeft><questTitle>Deeper In The Mine</questTitle></Quest></questLog><mailReceived><string>CF_Mines</string><string>CF_Fair</string></mailReceived><achievements><int>24</int><int>27</int><int>34</int></achievements><name>Robin</name><houseUpgradeLevel>2</houseUpgradeLevel><spouse xsi:nil="true" /><qiGems>12</qiGems>${appearance}${wallet}${collections}<UniqueMultiplayerID>123456789</UniqueMultiplayerID><someModdedField example="preserve-me">unknown nodes survive export</someModdedField></player><farmhands>${farmhand}</farmhands><locations><GameLocation xsi:type="Farm"><name>Farm</name><buildings><Building><buildingType>Coop</buildingType><indoors xsi:type="AnimalHouse"><name>Coop</name><farmAnimals><item><key><long>-9223372036854774926</long></key><value><FarmAnimal><name>Cluckers</name><type>Chicken</type><friendshipTowardFarmer>640</friendshipTowardFarmer><happiness>220</happiness><age>84</age></FarmAnimal></value></item><item><key><long>-9223372036854774927</long></key><value><FarmAnimal><name>Pepper</name><type>Duck</type><friendshipTowardFarmer>410</friendshipTowardFarmer><happiness>180</happiness><age>56</age></FarmAnimal></value></item></farmAnimals><animalsThatLiveHere><long>-9223372036854774926</long><long>-9223372036854774927</long></animalsThatLiveHere></indoors></Building><Building><buildingType>Barn</buildingType><indoors xsi:type="AnimalHouse"><name>Barn</name><farmAnimals><item><key><long>-9223372036854774928</long></key><value><FarmAnimal><name>Mochi</name><type>Cow</type><friendshipTowardFarmer>880</friendshipTowardFarmer><happiness>255</happiness><age>140</age></FarmAnimal></value></item></farmAnimals><animalsThatLiveHere><long>-9223372036854774928</long></animalsThatLiveHere></indoors></Building><Building><buildingType>Cabin</buildingType><farmhandReference>987654321</farmhandReference><indoors xsi:type="Cabin"><name>Cabin</name></indoors></Building></buildings><characters><NPC xsi:type="Cat"><name>Biscuit</name><friendshipTowardFarmer>720</friendshipTowardFarmer></NPC><NPC xsi:type="Horse"><name>Comet</name><friendshipTowardFarmer>0</friendshipTowardFarmer></NPC><NPC xsi:type="Child"><name>June</name><age>2</age><daysOld>84</daysOld><friendshipTowardFarmer>0</friendshipTowardFarmer></NPC></characters></GameLocation><GameLocation xsi:type="CommunityCenter"><name>CommunityCenter</name><bundles>${bundleEntries}</bundles><areasComplete><ArrayOfBoolean><boolean>true</boolean><boolean>true</boolean><boolean>false</boolean><boolean>false</boolean><boolean>false</boolean><boolean>false</boolean></ArrayOfBoolean></areasComplete><numberOfStarsOnPlaque>2</numberOfStarsOnPlaque></GameLocation></locations><bundleData>${bundleData}</bundleData><currentSeason>fall</currentSeason><dayOfMonth>14</dayOfMonth><year>2</year><weatherForTomorrow>Rain</weatherForTomorrow><locationWeather><item><key><string>Default</string></key><value><weatherForTomorrow>Rain</weatherForTomorrow></value></item><item><key><string>Island</string></key><value><weatherForTomorrow>Sun</weatherForTomorrow></value></item></locationWeather><whichFarm>0</whichFarm><uniqueIDForThisGame>123456789</uniqueIDForThisGame><gameVersion>1.6.15</gameVersion><millisecondsPlayed>48291033</millisecondsPlayed><grandpaScore>3</grandpaScore><goldenWalnuts>47</goldenWalnuts><dailyLuck>0.045</dailyLuck></SaveGame>`;
}

export function generateSampleInfo() {
  return `<?xml version="1.0" encoding="utf-8"?><Farmer xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema"><name>Robin</name><farmName>Studio</farmName><favoriteThing>starfruit</favoriteThing><money>45230</money><totalMoneyEarned>182450</totalMoneyEarned><name>Robin</name><houseUpgradeLevel>2</houseUpgradeLevel><spouse xsi:nil="true" /><hair>6</hair><skin>2</skin><accessory>-1</accessory><facialHair>-1</facialHair><shirt>10</shirt><hairstyleColor>${color(90, 50, 30)}</hairstyleColor><pantsColor>${color(60, 80, 140)}</pantsColor><newEyeColor>${color(40, 90, 60)}</newEyeColor></Farmer>`;
}
