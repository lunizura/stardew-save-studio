// Synthetic sample save so people can try the editor without a real file.
// Structurally faithful to a 1.6 save for every field the editor touches,
// plus unknown/modded-looking nodes to prove round-trip preservation.

function item(name, id, stack, quality, category, price) {
  return `<Item xsi:type="Object"><category>${category}</category><hasBeenInInventory>true</hasBeenInInventory><name>${name}</name><parentSheetIndex>${id}</parentSheetIndex><itemId>${id}</itemId><specialItem>false</specialItem><isRecipe>false</isRecipe><quality>${quality}</quality><Stack>${stack}</Stack><stack>${stack}</stack><price>${price}</price><edibility>-300</edibility><bigCraftable>false</bigCraftable><setNull>false</setNull><destroy>false</destroy><tileLocation><X>0</X><Y>0</Y></tileLocation><preserve>None</preserve><preservedParentSheetIndex>-1</preservedParentSheetIndex></Item>`;
}
const NIL = `<Item xsi:nil="true" />`;

function friendship(name, points, status = "Friendly") {
  return `<item><key><string>${name}</string></key><value><Friendship><Points>${points}</Points><GiftsThisWeek>1</GiftsThisWeek><TalkedToToday>false</TalkedToToday><GiftsToday>0</GiftsToday><Status>${status}</Status></Friendship></value></item>`;
}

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
    NIL, NIL, NIL, NIL, NIL, NIL, NIL, NIL, NIL, NIL,
  ].join("");
  const friendships = [
    friendship("Abigail", 1750), friendship("Sebastian", 1250),
    friendship("Leah", 2000, "Dating"), friendship("Robin", 750),
    friendship("Pierre", 500), friendship("Willy", 1000),
    friendship("Linus", 1500), friendship("Marnie", 250),
  ].join("");
  const bundleEntries = Array.from({ length: 30 }, (_, i) => {
    const slots = 3 + (i % 4);
    const donated = i < 11 ? slots : (i < 16 ? 1 : 0);
    const bools = Array.from({ length: slots }, (_, j) => `<boolean>${j < donated}</boolean>`).join("");
    return `<item><key><int>${i}</int></key><value><ArrayOfBoolean>${bools}</ArrayOfBoolean></value></item>`;
  }).join("");

  return `<?xml version="1.0" encoding="utf-8"?><SaveGame xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema"><player><name>Robin</name><farmName>Studio</farmName><favoriteThing>starfruit</favoriteThing><money>45230</money><totalMoneyEarned>182450</totalMoneyEarned><health>110</health><maxHealth>110</maxHealth><stamina>270</stamina><maxStamina>270</maxStamina><dailyLuck>0.045</dailyLuck><farmingLevel>7</farmingLevel><fishingLevel>5</fishingLevel><foragingLevel>6</foragingLevel><miningLevel>8</miningLevel><combatLevel>4</combatLevel><luckLevel>0</luckLevel><experiencePoints><int>4900</int><int>1400</int><int>2200</int><int>7100</int><int>900</int><int>0</int></experiencePoints><professions><int>1</int><int>6</int><int>13</int><int>18</int></professions><maxItems>24</maxItems><items>${inventory}</items><friendshipData>${friendships}</friendshipData><questLog><Quest xsi:type="ItemDeliveryQuest"><_currentObjective>Bring Jodi a cauliflower.</_currentObjective><_questDescription>Jodi needs a cauliflower for a recipe she is trying out.</_questDescription><_questTitle>Jodi's Request</_questTitle><rewardDescription>-1</rewardDescription><accepted>true</accepted><completed>false</completed><dailyQuest>true</dailyQuest><showNew>false</showNew><canBeCancelled>true</canBeCancelled><destroy>false</destroy><id>101</id><moneyReward>350</moneyReward><questType>3</questType><daysLeft>1</daysLeft><nextQuests><int>-1</int></nextQuests><questTitle>Jodi's Request</questTitle></Quest><Quest xsi:type="Quest"><_currentObjective>Reach level 40 in the mines.</_currentObjective><_questDescription>The Adventurer's Guild wants proof you can handle the deeper levels.</_questDescription><_questTitle>Deeper In The Mine</_questTitle><accepted>true</accepted><completed>false</completed><dailyQuest>false</dailyQuest><canBeCancelled>false</canBeCancelled><destroy>false</destroy><id>18</id><moneyReward>0</moneyReward><questType>2</questType><daysLeft>0</daysLeft><questTitle>Deeper In The Mine</questTitle></Quest></questLog><mailReceived><string>CF_Mines</string><string>CF_Fair</string></mailReceived><achievements><int>24</int><int>27</int><int>34</int></achievements><name>Robin</name><houseUpgradeLevel>2</houseUpgradeLevel><spouse xsi:nil="true" /><qiGems>12</qiGems><someModdedField example="preserve-me">unknown nodes survive export</someModdedField></player><locations><GameLocation xsi:type="Farm"><name>Farm</name><buildings><Building><buildingType>Coop</buildingType><indoors xsi:type="AnimalHouse"><name>Coop</name><farmAnimals><item><key><long>-9223372036854774926</long></key><value><FarmAnimal><name>Cluckers</name><type>Chicken</type><friendshipTowardFarmer>640</friendshipTowardFarmer><happiness>220</happiness><age>84</age></FarmAnimal></value></item><item><key><long>-9223372036854774927</long></key><value><FarmAnimal><name>Pepper</name><type>Duck</type><friendshipTowardFarmer>410</friendshipTowardFarmer><happiness>180</happiness><age>56</age></FarmAnimal></value></item></farmAnimals><animalsThatLiveHere><long>-9223372036854774926</long><long>-9223372036854774927</long></animalsThatLiveHere></indoors></Building><Building><buildingType>Barn</buildingType><indoors xsi:type="AnimalHouse"><name>Barn</name><farmAnimals><item><key><long>-9223372036854774928</long></key><value><FarmAnimal><name>Mochi</name><type>Cow</type><friendshipTowardFarmer>880</friendshipTowardFarmer><happiness>255</happiness><age>140</age></FarmAnimal></value></item></farmAnimals><animalsThatLiveHere><long>-9223372036854774928</long></animalsThatLiveHere></indoors></Building></buildings><characters><NPC xsi:type="Cat"><name>Biscuit</name><friendshipTowardFarmer>720</friendshipTowardFarmer></NPC></characters></GameLocation><GameLocation xsi:type="CommunityCenter"><name>CommunityCenter</name><bundles>${bundleEntries}</bundles><areasComplete><ArrayOfBoolean><boolean>true</boolean><boolean>true</boolean><boolean>false</boolean><boolean>false</boolean><boolean>false</boolean><boolean>false</boolean></ArrayOfBoolean></areasComplete><numberOfStarsOnPlaque>2</numberOfStarsOnPlaque></GameLocation></locations><currentSeason>fall</currentSeason><dayOfMonth>14</dayOfMonth><year>2</year><weatherForTomorrow>Rain</weatherForTomorrow><whichFarm>0</whichFarm><uniqueIDForThisGame>123456789</uniqueIDForThisGame><gameVersion>1.6.15</gameVersion><millisecondsPlayed>48291033</millisecondsPlayed><grandpaScore>3</grandpaScore><goldenWalnuts>47</goldenWalnuts></SaveGame>`;
}

export function generateSampleInfo() {
  return `<?xml version="1.0" encoding="utf-8"?><Farmer xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema"><name>Robin</name><farmName>Studio</farmName><money>45230</money><totalMoneyEarned>182450</totalMoneyEarned><name>Robin</name></Farmer>`;
}
