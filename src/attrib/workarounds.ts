import { CIVILIZATIONS } from "../lib/config/civs";
import { captureCallContext } from "../lib/utils/processors";
import { ItemSlug } from "../sdk/utils";
import { Ability, Building, Item, ItemType, Modifier, RecruitedUnit, Selector, Technology, Unit, Upgrade } from "../types/items";
import { KHAGANTE_SPAWN_COUNTS } from "./config";
import { setLocalized, copyLocalized, appendLocalized, transformLocalized, mutateLocalized, addDisplayClass, resolveOverride } from "./localize";
import type { RunContext } from "./run";
import { getTranslation } from "./translations";

const workarounds = new Map<string, Override>();
const NO_COSTS = { food: 0, wood: 0, stone: 0, gold: 0, vizier: undefined, oliveoil: undefined, silver: undefined, total: 0, time: 0, popcap: 0 };

// –––––– Fix Up Landmark ages ––––––

workaround("Fix Golden Tent Age", {
  predicate: (item) => item.baseId === "golden-tent",
  mutator: (item) => {
    item.age = 1;
    item.id = `${item.baseId}-${item.age}`;
  }
});

workaround("Fix Jiangnan Tower Age", {
  predicate: (item) => item.baseId === "jiangnan-tower",
  mutator: (item) => {
    item.age = 1;
    item.id = `${item.baseId}-${item.age}`;
  }
});

workaround("Fix Mount Lu Academy Age", {
  predicate: (item) => item.baseId === "mount-lu-academy",
  mutator: (item) => {
    item.age = 2;
    item.id = `${item.baseId}-${item.age}`;
  }
});

// –––––– Building Emplacements and Garrisons ––––––

workaround("Remove weapons from Chinese Village", {
  predicate: (item) => item.type === "building" && item.baseId === "village" && item.civs.includes("ch"),
  mutator: (item) => {
    item = item as Building;
    item.weapons = [];
  },
});

workaround("Remove all garrison weapons and from additional town centers and town center-like landmarks", {
  predicate: (item) => ["town-center", "kings-palace", "palace-of-swabia"].includes(item.baseId),
  mutator: (item) => ((item as Building).weapons = []),
});

workaround("Remove all garrison and emplacement weapons from Outposts and Wooden Fortresses", {
  predicate: (item) => ["outpost", "wooden-fortress"].includes(item.baseId),
  mutator: (item) => ((item as Building).weapons = []),
});

workaround("Remove all emplacements except springald from Stone Wall towers", {
  predicate: (item) => item.baseId === "stone-wall-tower",
  mutator: (item) => ((item as Building).weapons = [(item as Building).weapons.find((w) => w.name === "Springald")!]),
});

workaround("Remove all emplacement except default arrow from the Kremlin", {
  predicate: (item) => item.baseId === "kremlin",
  mutator: (item) => ((item as Building).weapons = [(item as Building).weapons.find((w) => w.name === "Bow" && w.damage == 10)!]),
});

workaround("Remove all garrison and emplacement weapons from capital town center, keeps and regular keep-like landmarks, leave the passive arrow emplacement as a 3x burst", {
  predicate: (item) =>
    ["capital-town-center", "keep", "the-white-tower", "palace-of-swabia", "elzbach-palace", "saharan-trade-network", "fort-of-the-huntress", "sea-gate-castle"].includes(
      item.baseId
    ),
  mutator: (item) => {
    item = item as Building;
    const bow = item.weapons.find((x) => x.name === "Bow");
    if (bow) {
      bow.burst = { count: 3 };
      if (item.baseId === "capital-town-center" && item.civs.every((c) => c == "en"  || c == "hl")) bow.burst.count = 6;
      item.weapons = [bow];
    } else item.weapons = [];
  },
});

workaround("Remove all garrison and emplacement weapons from the Red Palace, set 2x burst on default arbalest", {
  predicate: (item) => item.baseId === "red-palace",
  mutator: (item) => {
    item = item as Building;
    const arbalest = item.weapons.find((x) => x.name === "Arbalest")!;
    arbalest.burst = { count: 2 };
    item.weapons = [arbalest];
  },
  validator: (item) => (item as Building).weapons.length == 1 && (item as Building).weapons.filter((w) => w.type == "ranged" && w.damage == 60 && w.burst?.count == 2).length == 1,
});

workaround("Remove all garrison and emplacement weapons from the Japanese Castle except the Rocket", {
  predicate: (item) => item.baseId === "castle" && item.civs.includes("ja"),
  mutator: (item) => {
    item = item as Building;
    const rocket = item.weapons.find((x) => x.name === "Rocket")!;
    item.weapons = [rocket];
  },
});

workaround("Replace Great Wall Bastion generic bedcrossbow with 4 mounted landmark Bed Crossbows", {
  predicate: (item) => item.baseId === "great-wall-bastion",
  mutator: async (item, { context }) => {
    item = item as Building;
    const { parseWeapon } = await import("./weapons");
    const bedCrossbow = await parseWeapon("weapon/weapon_landmark_bedcrossbow_jin", context!);
    const bedCrossbows = Array(4)
      .fill(null)
      .map(() => structuredClone(bedCrossbow));
    const idx = item.weapons.findIndex((w) => w.id === "bed-crossbow");
    if (idx !== -1) {
      item.weapons.splice(idx, 1, ...bedCrossbows);
    } else {
      item.weapons.push(...bedCrossbows);
    }
  },
  validator: (item) =>
    (item as Building).weapons.filter((w) => w.attribName === "weapon_landmark_bedcrossbow_jin").length === 4 &&
    (item as Building).weapons.every((w) => w.attribName !== "weapon_keep_bedcrossbow_jin"),
});

workaround("Fix incorrect description from 'great bombard' used on regular cannon emplacements", {
  predicate: (item) => item.baseId === "cannon-emplacement" && item.description.includes("Great Bombard"),
  mutator: (item) => {
    setLocalized(item, "description", 11205517);
  },
});

workaround("Increase the Berkshire Palace range to 15, and double set the garrison burst to 6", {
  predicate: (item) => item.baseId === "berkshire-palace",
  mutator: (item) => {
    item = item as Building;
    const bow = item.weapons.find((x) => x.name === "Bow")!;
    bow.burst = { count: 6 };
    bow.range!.max = 15;
    item.weapons = [bow];
  },
  validator: (item) => (item as Building).weapons.filter((w) => w.type == "ranged" && w.burst?.count == 6 && w.range?.max == 15).length == 1,
});

workaround("Remove all weapons from the Spasskaya Tower, pick the Cannon as listed ranged weapon even though the Springald is technically also in place", {
  predicate: (item) => item.baseId === "spasskaya-tower",
  mutator: (item) => {
    item = item as Building;
    item.weapons = [item.weapons.find((x) => x.name === "Cannon")!];
  },
  validator: (item) => (item as Building).weapons.length == 1,
});

workaround("Remove naval arrow slits emplacement from the Dock", {
  predicate: (item) => item.baseId === "dock",
  mutator: (item) => ((item as Building).weapons = (item as Building).weapons.filter((w) => w.attribName !== "weapon_dock_arrows")),
});

// –––– Age availabiity ––––
// The below workarounds may have more to do with how we currently
// parse out the available ages and could potentially be fixed
// in some cases, we probably can't like research being marked in age 1
// but only being able to be clicked in the UI in age 3

workaround("Make Battering Ram and Siege Tower available from the feudal age", {
  ...overrideAge(["battering-ram", "siege-tower"], 2),
});

workaround("Make Abbasid Battering Ram and Siege Tower available from the dark age", {
  ...overrideAge(["battering-ram", "siege-tower"], 1, ["ab"]),
});

workaround("Make Imperiual Guard available from Imperial Age", {
  ...overrideAge(["imperial-guard"], 4),
});

workaround("Make Nest of Bees available from Castle Age", {
  ...overrideAge(["nest-of-bees", "clocktower-nest-of-bees"], 3),
});

workaround("Make Counterweight Trebuchet available from Castle Age", {
  ...overrideAge(["counterweight-trebuchet", "clocktower-counterweight-trebuchet"], 3),
});

workaround("Make trade ships available from Feudal Age", {
  ...overrideAge(["trade-ship", "lodya-trade-ship"], 2),
});

workaround("Make Galley and Junk available from Feudal Age", {
  ...overrideAge(["galley", "junk"], 2),
});

workaround("Make Baglah, War Junk and Galleass available from Castle Age", {
  ...overrideAge(["baglah", "war-junk", "galleass"], 3),
});

workaround("Make Rus Blessing Duration available from Castle Age", {
  ...overrideAge(["blessing-duration"], 3, ["ru"]),
});

workaround("Make Rus Castle Turret and Castle Watch available from Fuedal Age", {
  ...overrideAge(["castle-turret", "castle-watch"], 2, ["ru"]),
});

workaround("Make Rus Mounted Precision available from Imperial Age", {
  ...overrideAge(["mounted-precision"], 4, ["ru"]),
});

workaround("Make Rus Stone Walls available from Imperial Age", {
  ...overrideAge(["stone-wall", "stone-wall-tower", "stone-wall-gate"], 4, ["ru"]),
});

workaround("Make Abbasid Teak Masts available from Castle Age", {
  ...overrideAge(["teak-masts"], 3, ["ab"]),
});

workaround("Make Delhi Village Fortresses available from Castle Age", {
  ...overrideAge(["village-fortress"], 3, ["de"]),
});

workaround("Make English Wynguard Forces available from Imperial Age", {
  ...overrideAge(["wynguard-army", "wynguard-footmen", "wynguard-raiders", "wynguard-rangers"], 4, ["en", "hl"]),
});

//could do this by creating dependency from techs that unlock abilities, but doing workaround for the time being

workaround("Make Ability Arrow Volley available in Imperial Age", {
  ...overrideAge(["ability-arrow-volley"], 4, ["en"]),
});

workaround("Make Ability Saints Blessing available in Castle Age", {
  ...overrideAge(["ability-saints-blessing"], 3, ["ru"]),
});

workaround("Make Ability High Armory Production Bonus available in Imperial Age", {
  ...overrideAge(["ability-high-armory-production-bonus"], 4, ["ru"]),
});

workaround("Make Ability Static Deployment available in Imperial Age", {
  ...overrideAge(["ability-static-deployment"], 4, ["ru"]),
});

workaround("Make Ability Gallop available in Imperial Age", {
  ...overrideAge(["ability-gallop"], 4, ["ru"]),
});

workaround("Make Ability Fortitude available in Feudal Age", {
  ...overrideAge(["ability-fortitude"], 2, ["ot"]),
});

workaround("Make Ability blacksmith-and-university-influence available in Feudal Age", {
  ...overrideAge(["ability-blacksmith-and-university-influence"], 2, ["ot"]),
});

workaround("Make Ability Tower of Victory available in Feudal Age", {
  ...overrideAge(["ability-tower-of-victory-aura"], 2, ["de"]),
});

workaround("Make Ability Forced March available in Castle Age", {
  ...overrideAge(["ability-forced-march"], 3, ["de"]),
});

workaround("Make Ability Deploy Pavis available in Castle Age", {
  ...overrideAge(["ability-deploy-pavise"], 3, ["fr"]),
});

workaround("Make Ability Keep Influence available in Castle Age", {
  ...overrideAge(["ability-keep-influence"], 3, ["fr"]),
});

workaround("Make Ability activate-stealth available in Feudal Age", {
  ...overrideAge(["ability-activate-stealth"], 2, ["ma"]),
});

workaround("Make Ability huntress-stealth available in Imperial Age", {
  ...overrideAge(["ability-huntress-stealth"], 4, ["ma"]),
});

workaround("Make Ability camel-support available in Imperial Age", {
  ...overrideAge(["ability-camel-support"], 4, ["ab"]),
});

workaround("Make Proselytize available in Imperial Age", {
  ...overrideAge(["ability-proselytize"], 4, ["ab"]),
});

workaround("Make Artilery Shot available in Imperial Age", {
  ...overrideAge(["ability-artillery-shot"], 4, ["ab"]),
});

workaround("Make Imperial Spies available in Castle Age", {
  ...overrideAge(["ability-imperial-spies"], 3, ["ch"]),
});

workaround("Make Abbey Healing available in Feudal Age", {
  ...overrideAge(["ability-abbey-healing"], 2, ["en", "hl"]),
});

workaround("Make Food Festival available in Imperial Age", {
  ...overrideAge(["ability-food-festival"], 4, ["ma"]),
});

workaround("Make Military/Production Festival available in Imperial Age", {
  ...overrideAge(["ability-military-festival", "ability-production-festival"], 4, ["ma"]),
});

workaround("Make Siege Festival available in Imperial Age", {
  ...overrideAge(["ability-siege-festival"], 4, ["ma"]),
});

workaround("Make Trade Protection available in Imperial Age", {
  ...overrideAge(["ability-trade-protection"], 4, ["ot"]),
});

// ---- Abilities ----

// workaround("..", {
//   predicate: (item) => item.type === "ability" && item.attribName === "jeanne_d_arc_rallying_call_manatarms_fre_ha_01",
//   mutator: (item) => {
//     item = item as Ability;
//     item.age = 3;
//     item.id = `${item.baseId}-${item.age}`;
//   },
// });

workaround("Fix age and add ability props for great_wall_buff", {
  predicate: (item) => item.type === "ability" && item.attribName === "great_wall_buff_chi",
  mutator: (item) => {
    item = item as Ability;
    item.age = 4;
    item.id = `${item.baseId}-${item.age}`;
    item.active = "always";
    item.auraRange = 0;
    item.costs = { ...NO_COSTS, popcap: 0 };
    item.unlockedBy = ["buildings/great-wall-gatehouse"];
    item.activatedOn = ["buildings/stone-wall"];
  },
});

workaround("Fix age and add missing info for spirit_way", {
  predicate: (item) => item.type === "ability" && item.attribName === "spirit_way",
  mutator: (item, { getItem, parent }) => {
    item = item as Ability;
    item.age = 4;
    item.baseId = "ability-spirit-way";
    item.id = `${item.baseId}-${item.age}`;
    setLocalized(item, "name", 11186220);
    setLocalized(item, "description", { key: "spirit_way_ancestors_desc", args: [20, 20, 10] });
    item.icon_src = undefined;
    item.icon = "buildings/spirit-way-3.png";
    item.unlockedBy = ["buildings/spirit-way"];
  },
});

workaround("Add Saints Blessing requirements", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-saints-blessing",
  mutator: (item) => {
    item = item as Ability;
    item.activatedOn = ["units/warrior-monk"];
  },
});

workaround("Add High Armory Bonus requirements", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-high-armory-production-bonus",
  mutator: (item) => {
    item = item as Ability;
    item.activatedOn = ["buildings/siege-workshop", "buildings/high-armory"];
    item.unlockedBy = ["buildings/high-armory"];
  },
});

workaround("Add Gallop requirements", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-gallop",
  mutator: (item) => {
    item = item as Ability;
    item.unlockedBy = ["technologies/mounted-training"];
  },
});

workaround("Fix age and add missing info for kurultai_healing_aura_mon", {
  predicate: (item) => item.type === "ability" && item.attribName === "kurultai_healing_aura_mon",
  mutator: (item, { parent }) => {
    item.age = 3;
    item.baseId = "ability-kurultai-aura";
    item.id = `${item.baseId}-${item.age}`;
    setLocalized(item, "name", 11197236);
    copyLocalized(parent, item, "description");
    item.icon_src = undefined;
    item.icon = "buildings/kurultai-2.png";
  },
});

workaround("Fix age and add missing info for Keshik", {
  predicate: (item) => item.type === "ability" && item.attribName === "lancer_healing_mon",
  mutator: (item) => {
    item.age = 2;
    item.id = `${item.baseId}-${item.age}`;
    setLocalized(item, "name", { key: "keshik_healing" });
  },
});

workaround("Set conditions for Trade Protection", {
  predicate: (item) => item.type === "ability" && item.id.includes("trade-protection"),
  mutator: (item) => {
    item = item as Ability;
    item.activatedOn = ["buildings/keep", "buildings/sea-gate-castle"];
    item.unlockedBy = ["buildings/sea-gate-castle"];
  },
});

workaround("Set Prosteletize conditions", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-proselytize",
  mutator: (item) => {
    item = item as Ability;
    item.unlockedBy = ["technologies/proselytization"];
  },
});

workaround("Add Artillery Shot requirements", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-artillery-shot",
  mutator: (item) => {
    item = item as Ability;
    item.unlockedBy = ["buildings/college-of-artillery"];
  },
});

workaround("Add Fortify Ribauldequin requirements", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-fortify-ribauldequin",
  mutator: (item) => {
    item = item as Ability;
    item.unlockedBy = ["buildings/college-of-artillery"];
  },
});

workaround("Add toggle group and requirements for Khan abilities", {
  predicate: (item) =>
    item.type === "ability" &&
    (item.attribName === "khan_maneuver_signal_arrow_mon" || item.attribName === "khan_attack_speed_signal_arrow_mon" || item.attribName === "khan_defensive_signal_arrow_mon"),
  mutator: (item) => {
    item = item as Ability;
    item.toggleGroup = "khan_signal_ability_available";
    item.activatedOn = ["units/khan"];
  },
});

workaround("Add requirements for Yam", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-yam",
  mutator: (item) => {
    item = item as Ability;
    item.activatedOn = ["buildings/outpost"];
    item.unlockedBy = ["technologies/yam-network", "buildings/deer-stones"];
  },
});

workaround("Fix age and add missing info for Yam Network", {
  predicate: (item) => item.type === "ability" && item.attribName === "outpost_speed_improved_mon",
  mutator: (item) => {
    item = item as Ability;
    item.baseId = "ability-yam-network-improved";
    item.age = 2;
    item.id = `${item.baseId}-${item.age}`;
    setLocalized(item, "name", 11252413);
    item.auraRange = 12.5;
    item.active = "always";
    setLocalized(item, "description", 11226345);
    item.costs = { ...NO_COSTS, popcap: 0 };
    item.activatedOn = ["buildings/outpost"];
    item.unlockedBy = ["technologies/yam-network-improved"];
  },
});

workaround("Fix age and add missing info for Camel Support", {
  predicate: (item) => item.type === "ability" && item.attribName === "camel_support_aura_abb",
  mutator: (item) => {
    item = item as Ability;
    item.activatedOn = ["units/camel-rider", "units/camel-archer"];
    item.unlockedBy = ["technologies/camel-support"];
  },
});

workaround("Add ability info to Mehter speed formation", {
  predicate: (item) => item.type === "ability" && item.attribName === "mehter_default_formation_ott",
  mutator: (item) => {
    item = item as Ability;
    item.baseId = "ability-mehter-speed-bonus";
    item.id = `${item.baseId}-${item.age}`;
    item.auraRange = 6;
    item.active = "always";
    setLocalized(item, "name", 11217971);
    setLocalized(item, "description", { key: "formation_speed_bonus", args: [15] });
    item.costs = { ...NO_COSTS, popcap: 0 };
    item.activatedOn = ["units/mehter"];
    item.unlockedBy = ["technologies/mehter-drums"];
  },
});

workaround("Change names of Mehter abilities", {
  predicate: (item) => item.type === "ability" && !!item.attribName?.includes("mehter"),
  mutator: (item) => {
    item = item as Ability;
    item.baseId = item.baseId.replace("-off", "");
    item.id = `${item.baseId}-${item.age}`;
    mutateLocalized(item, "name", (name) => name.replace(/\s*[\(\uff08][^\)\uff09]*[\)\uff09]$/, ""));
    item.activatedOn = ["units/mehter"];
  },
});

workaround("Fix inaccurate ability info lancer_charge_bonus_damage", {
  predicate: (item) => item.type === "ability" && item.attribName === "lancer_charge_bonus_damage",
  mutator: (item) => {
    item = item as Ability;
    item.age = 2;
    item.id = `${item.baseId}-${item.age}`;
    setLocalized(item, "name", 11201593);
    setLocalized(item, "description", { key: "royal_knight_charge_damage_desc", args: [3, 5] });
    item.active = "always";
    item.costs = { ...NO_COSTS, popcap: 0 };
  },
});

workaround("Fix inaccurate ability info First Strike", {
  predicate: (item) => item.type === "ability" && item.attribName === "gbeto_ambush_buff_mal",
  mutator: (item) => {
    item = item as Ability;
    item.baseId = "ability-first-strike";
    item.age = 4;
    item.id = `${item.baseId}-${item.age}`;
    setLocalized(item, "description", { key: "musofadi_stealth_double_damage" });
    item.active = "always";
    item.costs = { ...NO_COSTS, popcap: 0 };
    item.activatedOn = ["units/musofadi-warrior", "units/musofadi-gunner"];
    item.unlockedBy = ["buildings/fort-of-the-huntress"];
  },
});

workaround("Add requirements to Huntress' Stealth", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-huntress-stealth",
  mutator: (item) => {
    item = item as Ability;
    item.activatedOn = ["buildings/fort-of-the-huntress"];
  },
});

workaround("Add requirements to Griot Bara Festivals", {
  predicate: (item) => item.type === "ability" && item.baseId.includes("festival") && item.civs.includes("ma"),
  mutator: (item) => {
    item = item as Ability;
    item.unlockedBy = ["buildings/griot-bara"];
  },
});

workaround("Add requirements to Coastal Navigation", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-coastal-navigation",
  mutator: (item) => {
    item = item as Ability;
    item.activatedOn = ["buildings/dock"];
  },
});

workaround("Fix inaccurate ability info inspired_infantry_hre", {
  predicate: (item) => item.type === "ability" && item.attribName === "inspired_infantry_hre",
  mutator: (item) => {
    item = item as Ability;
    item.baseId = "ability-inspired-warriors";
    item.age = 3;
    item.id = `${item.baseId}-${item.age}`;
    setLocalized(item, "name", 11182577);
    item.activatedOn = ["units/prelate"];
  },
});

workaround("Add requirements to Emergency Repair", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-emergency-repair",
  mutator: (item) => {
    item = item as Ability;
    item.unlockedBy = ["buildings/capital-town-center", "buildings/town-center", "buildings/elzbach-palace"];
  },
});

workaround("Fix id ability on dock garrison bonus", {
  predicate: (item) => item.type === "ability" && item.attribName === "relic_dock_bonus_hre",
  mutator: (item) => {
    item = item as Ability;
    item.baseId = "ability-relic-garrisoned-dock";
    item.age = 3;
    item.id = `${item.baseId}-${item.age}`;
    setLocalized(item, "name", { key: "relic_garrisoned_docks" });
    // ability-relic-garrisoned contains both effects for Dock and Defensive structures, this splits them up
    item.effects = item.effects?.filter((e) => e.property === "attackSpeed");
  },
});

workaround("Fix id ability on land garrison bonus", {
  predicate: (item) => item.type === "ability" && item.attribName === "relic_tower_keep_bonus_hre",
  mutator: (item) => {
    item = item as Ability;
    item.baseId = "ability-relic-garrisoned-keep";
    item.age = 3;
    item.id = `${item.baseId}-${item.age}`;
    setLocalized(item, "name", { key: "relic_garrisoned_defense" });
    // ability-relic-garrisoned contains both effects for Dock and Defensive structures, this splits them up
    item.effects = item.effects?.filter((e) => e.property !== "attackSpeed");
  },
});

workaround("Split French Town Center Production Bonus", {
  predicate: (item) => item.type === "ability" && item.attribName?.includes("town_center_production_age")!,
  mutator: (item) => {
    item = item as Ability;
    const age = +(item.attribName?.match(/age(\d)/)?.[1] ?? 1);
    const ageName = ["Dark", "Feudal", "Castle", "Imperial"][age - 1];
    item.baseId = `ability-town-center-production-speed-${ageName.toLowerCase()}-age`;
    item.age = age;
    item.id = `${item.baseId}-${age}`;
    setLocalized(item, "name", { key: `${ageName.toLowerCase()}_age_tc_prod_speed` });
    item.icon_src = undefined;
    item.icon = `buildings/town-center.png`;
  },
});

workaround("Add Abbey Healing requirements", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-abbey-healing",
  mutator: (item) => {
    item = item as Ability;
    item.activatedOn = ["buildings/abbey-of-kings"];
  },
});

workaround("Add requirements to Network of Castles", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-network-of-castles",
  mutator: (item) => {
    item = item as Ability;
    item.activatedOn = [
      "buildings/outpost",
      "buildings/stone-wall-tower",
      "buildings/town-center",
      "buildings/capital-town-center",
      "buildings/the-white-tower",
      "buildings/kings-palace",
      "buildings/keep",
      "buildings/berkshire-palace",
    ];
  },
});

workaround("Add requirements to Mill Influence", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-mill-influence",
  mutator: (item) => {
    item = item as Ability;
    item.activatedOn = ["buildings/mill"];
  },
});

workaround("Fix missing info Abbasid Golden Age Tiers", {
  predicate: (item) => item.type === "ability" && item.civs[0] === "ab" && item.attribName?.startsWith("golden_age_tier_")!,
  mutator: (item) => {
    item = item as Ability;
    const tier = parseInt(item.attribName?.match(/tier_(\d)/)?.[1] || "1");
    const tierCounts = [10, 20, 30, 50, 75];
    const tierDescIds = [11258340, 11274103, 11274102, 11274100, 11274101];
    const count = tierCounts[tier - 1] ?? 10;
    const descId = tierDescIds[tier - 1] ?? 11258340;

    item.age = 1;
    item.baseId = `ability-golden-age-tier-${tier}`;
    item.id = `${item.baseId}-${item.age}`;
    setLocalized(item, "name", { key: "golden_age_tier", args: [tier] });
    setLocalized(item, "description", { key: "structures_count_prefix", args: [count, descId] });
    item.unlockedBy = ["buildings/house-of-wisdom"];
    item.icon_src = undefined;
    item.icon = `abilities/ability-golden-age-tier-${tier}.png`;
  },
});

workaround("Set Medical Center requirements", {
  predicate: (item) => item.baseId === "ability-medical-centers",
  mutator: (item) => {
    item = item as Ability;
    item.unlockedBy = ["technologies/medical-centers"];
    setLocalized(item, "description", { id: 11263628, args: [1, 1] });
  },
});

workaround("Remove Medical Center from Ayyubids", {
  predicate: (item) => item.civs[0] == "ay" && item.baseId === "ability-medical-centers" && item.civs.includes("ay"),
  mutator: (item) => {
    (item as any)._skip = true;
  },
});

workaround("Remove Extra Materials from any civs that's not China", {
  predicate: (item) => item.baseId === "ability-extra-materials" && item.civs[0] !== "ch",
  mutator: (item) => {
    (item as any)._skip = true;
  },
});

const jeanneHeroLevels = {
  1: ["jeanne-darc-peasant"],
  2: ["jeanne-darc-hunter", "jeanne-darc-woman-at-arms"],
  3: ["jeanne-darc-mounted-archer", "jeanne-darc-knight"],
  4: ["jeanne-darc-markswoman", "jeanne-darc-blast-cannon"],
};

const jeanneHeroes = Object.values(jeanneHeroLevels).flat();

const jeanneReturnOfSaintCosts = {
  1: generateCosts({ gold: 100, popcap: 1 }),
  2: generateCosts({ gold: 250, popcap: 1 }),
  3: generateCosts({ gold: 500, popcap: 1 }),
  4: generateCosts({ gold: 1000, popcap: 1 }),
};

workaround("Set Jeanne buyback costs on heroes", {
  predicate: (item) => item.type === "unit" && jeanneHeroes.includes(item.baseId),
  mutator: (item) => {
    item = item as Ability;
    item.costs = jeanneReturnOfSaintCosts[Object.keys(jeanneHeroLevels).find((x) => jeanneHeroLevels[x].includes(item.baseId))!];
  },
});

workaround("Add 'Hero' class to Jeanne heroes", {
  predicate: (item) => item.type === "unit" && jeanneHeroes.includes(item.baseId),
  mutator: (item) => {
    item = item as Ability;
    item.displayClasses.push("Hero");
    item.classes.push("hero");
  },
});

workaround("Mark Consecrate as manual ability", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-consecrate",
  mutator: (item) => {
    item = item as Ability;
    item.active = "manual";
  },
});

workaround("Mark Divine Restoration as manual ability", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-divine-restoration",
  mutator: (item) => {
    item = item as Ability;
    item.active = "manual";
  },
});
const jeanneLevels = [
  ["ability-path-of-the-warrior", "ability-path-of-the-archer"],
  ["ability-champion-companions", "ability-rider-companions"],
  ["ability-field-commander", "ability-gunpowder-monarch"],
];
const jeanneLevelUps = jeanneLevels.flat();
workaround("Change Jeanne d'Arc Level Choices to Technology", {
  predicate: (item) => item.type === "ability" && jeanneLevelUps.includes(item.baseId),
  mutator: (item) => {
    item = item as Technology;
    item.type = "technology";

    const level = jeanneLevels.findIndex((x) => x.includes(item.baseId)) + 2;
    item.age = 0;
    item.baseId = item.baseId.replace("ability-", `level-${level}-`);
    item.displayClasses = [];
    item.classes = ["hero", "level-up-choice"]; // Abilities don't have default classes
    addDisplayClass(item, { key: "hero_level_up_choice" });
    const levelOptEn = resolveOverride("level_option", [level], "en")!;
    const reqXpEn = resolveOverride("requires_experience", [500], "en")!;
    item.description = `${levelOptEn}\n\n${item.description}\n\n${reqXpEn}`;
    if (item.translations) {
      for (const [locale, t] of Object.entries(item.translations)) {
        if (t.description) {
          const levelOptLoc = resolveOverride("level_option", [level], locale) ?? levelOptEn;
          const reqXpLoc = resolveOverride("requires_experience", [500], locale) ?? reqXpEn;
          t.description = `${levelOptLoc}\n\n${t.description}\n\n${reqXpLoc}`;
        }
      }
    }
    item.id = `${item.baseId}-${item.age}`;
  },
});

workaround("Set Jeanne d'Arc ability requirements", {
  predicate: (item) => item.type === "ability" && item.civs[0] == "je",
  mutator: (item) => {
    item = item as Ability;
    const required = {
      // "holy-wrath": ["level-2-path-of-the-warrior"],
      // "divine-arrow": ["level-2-path-of-the-archer"],
      // "divine-blast": ["level-2-path-of-the-archer"],
      // consecrate: ["level-2-path-of-the-warrior", "level-2-path-of-the-archer"],
      // "divine-restoration": ["level-2-path-of-the-warrior", "level-2-path-of-the-archer"],
      "to-arms-men": ["level-3-champion-companions"],
      "riders-ready": ["level-3-rider-companions"],
      "galvenize-the-righteous": ["level-3-champion-companions", "level-3-rider-companions"],
      "strength-of-heaven": ["level-4-field-commander"],
      "valorous-inspiration": ["level-4-gunpowder-monarch"],
    };

    const id = item.baseId.replace("ability-", "");
    if (Object.keys(required).includes(id)) {
      item.unlockedBy = required[id].map((x) => `technologies/${x}`);
      item.active = "manual";
    }
  },
});

workaround("Merge Elite Champion", {
  predicate: (item) => item.type === "unit" && item.baseId === "jeannes-elite-champion",
  mutator: (item) => {
    item.baseId = "jeannes-champion";
    item.id = `${item.baseId}-${item.age}`;
  },
});

workaround("Merge Elite Rider", {
  predicate: (item) => item.type === "unit" && item.baseId === "jeannes-elite-rider",
  mutator: (item) => {
    item.baseId = "jeannes-rider";
    item.id = `${item.baseId}-${item.age}`;
  },
});

workaround("Add auto upgrade info to companions", {
  predicate: (item) => item.type === "unit" && ["jeannes-champion", "jeannes-rider"].includes(item.baseId),
  mutator: (item) => {
    appendLocalized(item, "description", { key: "jeanne_elite_level_4" });
  },
});

// Set Dragon Fire Age to 3
workaround("Set Dragon Fire Age to 3", { ...overrideAge(["dragon-fire"], 3) });

workaround("Set Desert Raider abilities to manual", {
  predicate: (item) => item.type === "ability" && item.baseId.startsWith("ability-desert-raider"),
  mutator: (item) => {
    item = item as Ability;
    item.active = "manual";
  },
});

workaround("Fix missing info Ayyubid Golden Age Tiers", {
  predicate: (item) => item.type === "ability" && item.civs[0] === "ay" && item.attribName?.startsWith("golden_age_tier_")! && item.attribName?.endsWith("_ha_01")!,
  mutator: (item) => {
    item = item as Ability;
    const createEffects = (property: string, value: number, select: Selector) => [
      {
        property: "unknown",
        select,
        effect: "multiply",
        value,
        type: "influence",
      },
      {
        property: "unknown",
        select: { id: ["house-of-wisdom"] },
        effect: "change",
        value: 0,
        type: "ability",
      },
    ];
    const tier = parseInt(item.attribName?.match(/tier_(\d)/)?.[1] || "1");
    const tierCounts = [10, 20, 30, 50, 75];
    const tierDescIds = [11184077, 11184078, 11184079, 11255808, 11255809];
    const count = tierCounts[tier - 1] ?? 10;
    const descId = tierDescIds[tier - 1] ?? 11184077;

    const tiers = {
      1: { effects: createEffects("gatherRate", 1.1, { id: ["villager"] }) },
      2: { effects: createEffects("researchSpeed", 1.5, { class: [["building"]] }) },
      3: { effects: createEffects("productionSpeed", 1.2, { class: [["building"]] }) },
      4: { effects: createEffects("cost", 0.8, { class: [["siege"]] }) },
      5: { effects: createEffects("attackSpeed", 0.83, { id: ["camel-lancer", "desert-raider"] }) },
    } as const;

    item.baseId = `ability-golden-age-tier-${tier}`;
    item.id = `${item.baseId}-${item.age}`;
    setLocalized(item, "name", { key: "golden_age_tier", args: [tier] });
    setLocalized(item, "description", { key: "structures_count_prefix", args: [count, descId] });
    item.effects = tiers[tier as keyof typeof tiers]?.effects ?? [];
    item.unlockedBy = ["buildings/house-of-wisdom"];
    item.icon_src = undefined;
    item.icon = `abilities/ability-golden-age-tier-${tier}.png`;
  },
});

workaround("Set Atabag Buff requirements", {
  predicate: (item) => item.type === "ability" && item.attribName === "production_building_enhance_abb",
  mutator: (item) => {
    item = item as Ability;
    item.unlockedBy = ["units/atabeg", "technologies/feudal-trade-wing-advisors"];
  },
});

workaround("Set Dervish Mass Heal requirements", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-mass-heal",
  mutator: (item) => {
    item = item as Ability;
    item.activatedOn = ["units/dervish"];
  },
});

workaround("Set Structural Reinforcement requirements", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-structural-reinforcements",
  mutator: (item) => {
    item = item as Ability;
    item.unlockedBy = ["technologies/siege-carpentry"];
  },
});

workaround("Set Bedouin units requirements", {
  predicate: (item) => item.type === "unit" && ["bedouin-swordsman", "bedouin-skirmisher"].includes(item.baseId),
  mutator: (item) => {
    item = item as Unit;
    item.unlockedBy = ["technologies/feudal-trade-wing-bazaar", "technologies/castle-trade-wing-bazaar", "technologies/imperial-trade-wing-bazaar"];
    appendLocalized(item, "description", { key: "requires_trade_wing_bazaar" });
  },
});

workaround("Ayyubid House of Wisdom Wings", {
  predicate: (item) => item.civs[0] == "ay" && item.type === "technology" && item.baseId.includes("-wing-"),
  mutator: (item) => {
    if (item.classes.includes("scar_dark_age_upgrade")) item.age = 1;
    if (item.classes.includes("scar_feudal_age_upgrade")) item.age = 2;
    if (item.classes.includes("scar_castle_age_upgrade")) item.age = 3;
    if (item.classes.includes("scar_imperial_age_upgrade")) item.age = 4;
    item.baseId = ["", "feudal-", "castle-", "imperial-", "bonus-"][item.age] + item.baseId;
    const ageKey = ["", "feudal", "castle", "imperial", "bonus"][item.age];
    const [wingEn, nameEn] = item.name.split(/\s*[:：]\s*/);
    item.name = resolveOverride(`${ageKey}_wing`, [nameEn, wingEn], "en") ?? `${nameEn}\n(${["", "Feudal", "Castle", "Imperial", "Bonus"][item.age]} ${wingEn})`;
    if (item.translations) {
      for (const [locale, t] of Object.entries(item.translations)) {
        if (t.name) {
          const parts = t.name.split(/\s*[:：]\s*/);
          if (parts.length >= 2) {
            const [locWing, locName] = parts;
            t.name = resolveOverride(`${ageKey}_wing`, [locName, locWing], locale) ?? t.name;
          }
        }
      }
    }
    item.id = `${item.baseId}-${item.age}`;
  },
});

workaround("Make Military Affairs Bureau available from Feudal Age", {
  ...overrideAge(["military-affairs-bureau"], 2, ["zh"]),
});

workaround("Make Regional Inspection available from Castle Age", {
  ...overrideAge(["regional-inspection"], 3, ["zh"]),
});

workaround("Make Single Whip Reform available from Castle Age", {
  ...overrideAge(["single-whip-reform"], 3, ["zh"]),
});

workaround("Make Imperial Red Seals available from Imperial Age", {
  ...overrideAge(["imperial-red-seals"], 4, ["zh"]),
});

workaround("Temple of the sun toggle Abilities", {
  predicate: (item) => item.type === "ability" && item.civs[0] == "zx" && item.baseId.startsWith("ability-divine-"),
  mutator: (item) => {
    item = item as Ability;
    item.activatedOn = ["buildings/temple-of-the-sun"];
  },
});

// zx units imperial-guard and yuan-raider: Add to description "\n\n Requires Dynastic Protectors researched at Zhu Xi's Library."
workaround("Add requirements to Imperial Guard and Yuan Raider", {
  predicate: (item) => item.type === "unit" && ["imperial-guard", "yuan-raider"].includes(item.baseId),
  mutator: (item) => {
    item = item as Unit;
    appendLocalized(item, "description", { key: "requires_dynastic_protectors" });
  },
});

workaround("Set Body of Iron active to manual", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-body-of-iron",
  mutator: (item) => {
    item = item as Ability;
    item.active = "manual";
  },
});

workaround("Remove Ancient Techniques from Zhu Xi", {
  predicate: (item) => item.type === "technology" && item.civs[0] == "zx" && item.baseId === "ancient-techniques",
  mutator: (item) => {
    (item as any)._skip = true;
  },
});

// add select: { id: ['zhuge-nu', 'crossbow'] } to every effects on technology 10000-bolts
workaround("Set 10000 Bolts requirements", {
  predicate: (item) => item.type === "technology" && item.baseId === "10000-bolts",
  mutator: (item) => {
    item = item as Technology;
    item.effects = item.effects?.map((e) => ({ ...e, select: { id: ["zhuge-nu", "crossbow"] } }));
  },
});

// add 'cistern' to ability-akritoi-defense prdoucedBy, set activatedOn to buildings cistern-of-the-first-hill and cistern
workaround("Set Akritoi Defense requirements", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-akritoi-defense",
  mutator: (item) => {
    item = item as Ability;
    item.producedBy.push("cistern");
    item.activatedOn = ["buildings/cistern-of-the-first-hill", "buildings/cistern"];
  },
});

// add cistern-of-the-first-hill to ability-automatic-pilgrim-flask-off activatedOn
workaround("Set Automatic Pilgrim Flask requirements", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-automatic-pilgrim-flask-off",
  mutator: (item) => {
    item = item as Ability;
    mutateLocalized(item, "name", (name) => name.replace(/\s*[\(\uff08][^\)\uff09]*[\)\uff09]$/, ""));
    item.activatedOn = ["buildings/cistern-of-the-first-hill"];
    item.baseId = "ability-automatic-pilgrim-flask";
    item.id = `${item.baseId}-${item.age}`;
  },
});

// remove last line from description of ability-pilgrim-flask and requirement to cistern-of-the-first-hill
workaround("Set Pilgrim Flask requirements", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-pilgrim-flask",
  mutator: (item) => {
    item = item as Ability;
    mutateLocalized(item, "description", (desc) => desc.split("\n")[0]);
    item.unlockedBy = ["buildings/cistern-of-the-first-hill"];
  },
});

// Set border-settlements tech as requirement fro ability-border-settlement
workaround("Set Border Settlement requirements", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-border-settlement",
  mutator: (item) => {
    item = item as Ability;
    item.unlockedBy = ["technologies/border-settlements"];
  },
});

// set ability-triumph activation on imperial-hippodrome
workaround("Set Triumph requirements", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-triumph",
  mutator: (item) => {
    item = item as Ability;
    item.activatedOn = ["buildings/imperial-hippodrome"];
    item.auraRange = 0;
  },
});

// set ability-dialecticus, ability-conscriptio, ability-praesidium to be activatedOn cistern-of-the-first-hill
workaround("Set Dialecticus, Conscriptio, Praesidium requirements", {
  predicate: (item) => item.type === "ability" && ["ability-dialecticus", "ability-conscriptio", "ability-praesidium"].includes(item.baseId),
  mutator: (item) => {
    item = item as Ability;
    item.activatedOn = ["buildings/cistern", "buildings/cistern-of-the-first-hill"];
  },
});

// set ability-shield-wall-1 to manual
workaround("Set Shield Wall requirements", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-shield-wall",
  mutator: (item) => {
    item = item as Ability;
    item.active = "manual";
  },
});

// ability-irrigated set activatedOn cistern and cistern of hill
// Villager gathering rate increased +???% by a nearby Cistern.

workaround("Set Irrigated requirements", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-irrigated",
  mutator: (item) => {
    item = item as Ability;
    item.activatedOn = ["buildings/cistern", "buildings/cistern-of-the-first-hill"];
    setLocalized(item, "name", 11255066);
    setLocalized(item, "description", { key: "byzantine_irrigated_desc", args: ["10/14/18/22/26"] });
  },
});

// ability-improved-torch set acitivatedOn to scout
workaround("Set Improved Torch requirements", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-improved-torch",
  mutator: (item) => {
    item = item as Ability;
    item.activatedOn = ["units/scout"];
  },
});

// require Great Winery for ability-synergistic-crops
workaround("Set Synergistic Crops requirements", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-synergistic-crops",
  mutator: (item) => {
    item = item as Ability;
    item.unlockedBy = ["buildings/grand-winery"];
  },
});

// chainge ability-oil-harvest description
workaround("Set Oil Harvest description to all modes", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-oil-harvest",
  mutator: (item) => {
    item = item as Ability;
    setLocalized(item, "description", { id: 11251700, args: [50, 20, 10, 20, 20] });
  },
});

// chainge ability-oil-commerce description
workaround("Set Oil Commerce description ", {
  predicate: (item) => item.type === "ability" && item.baseId === "ability-oil-commerce",
  mutator: (item) => {
    item = item as Ability;
    setLocalized(item, "description", { key: "byzantine_oil_commerce_desc", args: [20] });
  },
});

// change mercenary upgrades to technology
// veteran-mercenaries, elite-mercenaries
workaround("Set Mercenary Upgrades to technologies", {
  predicate: (item) => item.type === "upgrade" && ["veteran-mercenaries", "elite-mercenaries"].includes(item.baseId),
  mutator: (item) => {
    item = item as Technology;
    item.type = "technology";
    item.producedBy = ["mercenary-house", "golden-horn-tower"];
  },
});

workaround("Add Mercenary Contracts to mercenary House", {
  predicate: (item) => item.type === "technology" && item.baseId.endsWith("-mercenary-contract"),
  mutator: (item) => {
    item = item as Technology;
    item.producedBy = ["mercenary-house", "golden-horn-tower"];
  },
});

workaround("Remove Tower of The Sultan from Byzantines", {
  predicate: (item) => item.civs[0] == "by" && item.type === "unit" && item.baseId === "tower-of-the-sultan",
  mutator: (item) => {
    (item as any)._skip = true;
  },
});

workaround("Set Mercenary requirements", {
  predicate: (item) => item.type === "unit" && item.civs[0] == "by" && (item.attribName?.endsWith("_merc_byz")! || ["sipahi"].includes(item.baseId)),
  mutator: (item) => {
    item = item as Unit;

    const mercenaries: Record<string, [number, ItemSlug[]]> = {
      keshik: [2, ["technologies/eastern-mercenary-contract"]],
      ghulam: [3, ["technologies/eastern-mercenary-contract", "technologies/veteran-contract"]],
      "tower-elephant": [1, ["technologies/eastern-mercenary-contract", "technologies/elite-contract"]],
      longbowman: [5, ["technologies/western-mercenary-contract"]],
      landsknecht: [3, ["technologies/western-mercenary-contract", "technologies/veteran-contract"]],
      streltsy: [3, ["technologies/western-mercenary-contract", "technologies/veteran-contract"]],
      javelin: [4, ["technologies/silk-road-contract"]],
      "camel-rider": [2, ["technologies/silk-road-contract", "technologies/veteran-contract"]],
      grenadier: [2, ["technologies/silk-road-contract", "technologies/elite-contract"]],
      //roll 1
      "desert-raider": [3, ["buildings/trade-post"]],
      mangudai: [3, ["buildings/trade-post"]],
      // roll 2
      "royal-knight": [2, ["buildings/trade-post"]],
      "horse-archer": [3, ["buildings/trade-post", "technologies/veteran-contract"]],
      // roll 3
      sipahi: [3, ["buildings/trade-post"]],
      arbaletrier: [4, ["buildings/trade-post", "technologies/veteran-contract"]],
      // roll 4
      "war-elephant": [1, ["buildings/trade-post", "technologies/elite-contract"]],
      "zhuge-nu": [5, ["buildings/trade-post"]],
      // rol 5
      "camel-archer": [2, ["buildings/trade-post"]],
      "musofadi-warrior": [5, ["buildings/trade-post"]],
      // foreign-engineering-company
      "nest-of-bees": [1, ["buildings/foreign-engineering-company"]],
      "huihui-pao": [1, ["buildings/foreign-engineering-company"]],
      "royal-cannon": [1, ["buildings/foreign-engineering-company"]],
    };
    if (!Object.keys(mercenaries).includes(item.baseId)) return;
    const [count, unlockedBy] = mercenaries[item.baseId];
    item.unlockedBy = unlockedBy;
    // item.costs.popcap = item.costs.popcap! * count;
    // item.costs.oliveoil = item.costs.oliveoil! * count;
    if (count > 1) appendLocalized(item, "description", { key: "mercenary_purchased_units_oil", args: [count, item.costs.oliveoil! * count] });
    else appendLocalized(item, "description", { key: "mercenary_purchased_oil", args: [item.costs.oliveoil!] });
    if (unlockedBy.includes("technologies/silk-road-contract")) appendLocalized(item, "description", { key: "requires_silk_road_contract" });
    else if (unlockedBy.includes("technologies/eastern-mercenary-contract")) appendLocalized(item, "description", { key: "requires_eastern_mercenary_contract" });
    else if (unlockedBy.includes("technologies/western-mercenary-contract")) appendLocalized(item, "description", { key: "requires_western_mercenary_contract" });
    if (unlockedBy.includes("buildings/trade-post"))
      appendLocalized(item, "description", { key: "mercenary_post_chance_desc", args: [20] });
  },
});

workaround("Split up Macedonian Techs since it's two techs per age", {
  predicate: (item) => item.civs[0] == "mac" && item.type === "technology" && ["fortifications", "blade-inlaying", "scale-barding", "pattern-welding", "butted-chainmail", "sharpening-stones", "lamellar-armor", "iron-fittings"].includes(item.baseId),
  mutator: (item) => {
    const level = parseInt(item.attribName?.match(/\d+/)?.at(0) || "1");
    const code = (level % 2) ? "a" : "b";
    
    appendLocalized(item, "description", { key: "can_be_researched_twice" });
    mutateLocalized(item, "name", (name) => `${name} (${level}/6)`);
    item.id = item.id.replace(/-(\d+)$/, `-tier${level}-\$1`);
    item.baseId = item.baseId + `-tier${level}`;
    item.icon = item.icon?.replace(/-(\d+)/, `-tier${level}-\$1`);
  },
});

// –––– Unit weapons ––––

workaround("Remove daggers from ranged units", {
  predicate: (item) => item.type === "unit" && (item.classes.includes("ranged") || item.baseId == "janissary") && item.weapons.some((w) => w.name === "Dagger"),
  mutator: (item) => {
    item = item as Unit;
    item.weapons = item.weapons.filter((w) => w.name !== "Dagger");
  },
});

workaround("Remove spearwall attack from spearman, until we can nicely display secondary weapons", {
  predicate: (item) => item.type === "unit" && item.attribName!.includes("unit_spearman") && item.weapons.some((w) => w.name === "Spearwall"),
  mutator: (item) => {
    item = item as Unit;
    item.weapons = item.weapons.filter((w) => !["Spearwall", "Nagae Yari"].includes(w.name!));
  },
});

workaround("Remove palings and incendiary arrowfrom Longbowman, as they are behing an ability and until we can nicely display secondary weapons", {
  predicate: (item) => item.type === "unit" && item.baseId === "longbowman",
  mutator: (item) => {
    item = item as Unit;
    item.weapons = item.weapons.filter((w) => w.attribName?.startsWith("weapon_archer_") && w.type === "ranged");
  },
});

workaround("Remove melee attack from Streltsy, until we can nicely display secondary weapons", {
  predicate: (item) => item.type === "unit" && item.baseId === "streltsy",
  mutator: (item) => {
    item = item as Unit;
    item.weapons = item.weapons.filter((w) => w.type !== "melee");
  },
});

workaround("Remove charge attack from knights and lancers, until we can nicely display secondary weapons", {
  predicate: (item) => item.type === "unit" && ["knight", "royal-knight", "lancer"].includes(item.baseId),
  mutator: (item) => {
    item = item as Unit;
    item.weapons = item.weapons.filter((w) => !w.attribName!.includes("_charge"));
  },
});

workaround("Remove torch bonus vs siege from all units except villagers", {
  predicate: (item) => item.type === "unit" && !item.attribName?.includes("unit_villager") && item.weapons.some((w) => w.name === "Torch"),
  mutator: (item) => {
    item = item as Unit;
    item.weapons.find((w) => w.name === "Torch")!.modifiers = [];
  },
});

workaround("Remove all weapons but the knife and torch from the villagers, except English", {
  predicate: (item) => item.type === "unit" && item.baseId === "villager" && !(item.civs.includes("en") || item.civs.includes("hl")),
  mutator: (item) => {
    item = item as Unit;
    const torch = item.weapons.find((w) => w.name === "Torch")!;
    const knife = item.weapons.find((w) => w.name === "Knife")!;
    item.weapons = [torch, knife];
  },
  validator: (item) => (item as Unit).weapons.filter(Boolean).length == 2,
});

workaround("Remove all weapons but the bow and torch from the English villager", {
  predicate: (item) => item.type === "unit" && item.baseId === "villager" && (item.civs.includes("en") || item.civs.includes("hl")),
  mutator: (item) => {
    item = item as Unit;
    const bow = item.weapons.find((w) => w.attribName === "weapon_villager_militarized_2_eng")!;
    const torch = item.weapons.find((w) => w.name === "Torch")!;
    item.weapons = [bow, torch];
  },
  validator: (item) => (item as Unit).weapons.filter(Boolean).length == 2,
});

workaround("Remove all weapons except one melee from Scouts", {
  predicate: (item) => item.type === "unit" && (item.baseId === "scout" || item.attribName?.startsWith("unit_scout_")!),
  mutator: (item) => {
    item = item as Unit;
    item.weapons = [item.weapons.find((w) => w.type === "melee" && w.attribName?.startsWith("weapon_scout_"))!];
  },
  validator: (item) => (item as Unit).weapons.filter((w) => w.type == "melee" && w.damage > 0).length == 1,
});

workaround("Scout scaling", {
  predicate: (item) => item.type === "unit" && item.baseId !== "scout" && item.attribName?.startsWith("unit_scout_")!,
  mutator: (item) => {
    item = item as Unit;
    item.baseId = "scout";
    item.id = `scout-${item.age}`;
  },
});

workaround("Remove charge attack from Horseman and Ghazi Raider, except for mongols, who only have charge", {
  predicate: (item) => item.type === "unit" && ["horseman", "ghazi-raider"].includes(item.baseId),
  mutator: (item) => {
    item = item as Unit;
    item.weapons = item.weapons.filter((w) => !w.attribName!.includes("_charge") && !w.attribName!.includes("hippodrome_byz"));
  },
  validator: (item) => (item as Unit).weapons.filter((w) => w.type === "melee").length == 1,
});

workaround("Remove torch from Tower Elephant", {
  predicate: (item) => item.baseId == "tower-elephant",
  mutator: (item) => {
    item = item as Unit;
    item.weapons = item.weapons.filter((w) => w.attribName != "weapon_torch_elephant_archer_sul");
  },
});

workaround("Remove crossbow, archer and torch from Sultan's Elite Tower Elephant, set burst of 2 to Handcannoneers", {
  predicate: (item) => item.baseId == "sultans-elite-tower-elephant",
  mutator: (item) => {
    item = item as Unit;
    const handcannon = item.weapons.find((w) => w.attribName == "weapon_war_elephant_tower_handcannon_4_sul");
    handcannon!.burst = { count: 2 };
    item.weapons = [...item.weapons.filter((w) => w.type != "ranged" && w.type != "fire"), handcannon!];
  },
  validator: (item) => (item as Unit).weapons.length == 2,
});

workaround("Change the individuals cannons on Warships to just 1 with a burst of half the total cannons (one side)", {
  predicate: (item) => ["carrack", "xebec", "baochuan"].includes(item.baseId),
  mutator: (item) => {
    item = item as Unit;
    const cannons = item.weapons.filter((w) => w.attribName?.startsWith("weapon_naval_warship_cannon_"));
    const cannon = cannons[0]!;
    cannon.burst = { count: cannons.length / 2 };
    item.weapons = [cannon];
  },
  validator: (item) => (item as Unit).weapons.length == 1,
});

workaround("Remove the unused cannons and upgradable swivel cannon from Springald Ships, keep only one ballista", {
  predicate: (item) => ["hulk", "baghlah", "war-junk", "war-canoe", "lodya-attack-ship"].includes(item.baseId),
  mutator: (item) => {
    item = item as Unit;
    const ballista = item.weapons.find((w) => w.attribName?.includes("weapon_naval_combat_ship_springald"))!;
    item.weapons = item.weapons.filter((w) => !["weapon_naval_swivel_cannon", "weapon_naval_mounted_gun"].includes(w.attribName!));
    item.weapons = [ballista];
  },
  validator: (item) => (item as Unit).weapons.length == 1,
});

workaround("Remove the upgrade locked Javelin/Incendiary from the Hunting Canoe", {
  predicate: (item) => item.baseId == "hunting-canoe",
  mutator: (item) => {
    item = item as Unit;
    item.weapons = item.weapons.filter((w) => !["weapon_naval_javelin_burst", "weapon_naval_arrow_ship_incendiary"].includes(w.attribName!));
  },
  validator: (item) => (item as Unit).weapons.length == 1,
});

workaround("Remove leadshot handcannon from any unit", {
  predicate: (item) => item.type === "unit" && item.weapons.length > 1,
  mutator: (item) => {
    item = item as Unit;
    item.weapons = item.weapons.filter(Boolean).filter((w) => !["weapon_handcannon_4_leadshot"].includes(w.attribName!));
  },
  validator: (item) => true,
});

// This is both the most questionable and most effective way to ensure a simple
// weapon structure, removing any duplicates and keeping the first
// for units with volleys, the burst shoudld have been added in a workaround
workaround("Deduplicating unit weapons with the same name, keeping the first", {
  predicate: (item) => item.type === "unit" && item.weapons.length > 1,
  mutator: (item) => {
    item = item as Unit;
    item.weapons = item.weapons.reduce((wps, w) => {
      wps = wps.filter(Boolean);
      if (!wps.some((wp) => w.name == wp.name)) wps.push(w);
      return wps;
    }, [] as Unit["weapons"]);
  },
});

workaround("Modify King scaling to be more descriptive", {
  predicate: (item) => item.attribName?.startsWith("upgrade_abbey_king_") || false,
  mutator: (item) => {
    const isCastle = item.attribName?.includes("_castle");
    const age = isCastle ? 3 : 4;
    const ageId = isCastle ? 11181808 : 11181809;
    const base: Partial<Item> = {
      id: `upgrade-king-${age}`,
      baseId: `upgrade-king-${age}`,
      age,
      classes: [
        "english_upgrade",
        "military_upgrade",
        isCastle ? "scar_castle_age_upgrade" : "scar_imperial_age_upgrade",
        "scar_tiered_upgrade",
        "scar_unit_upgrade",
      ],
      icon: "units/king-2.png",
    };
    Object.assign(item, base);
    item.displayClasses = [];
    addDisplayClass(item, { key: "king_scaling_technology" });
    setLocalized(item, "name", { key: "unit_age_name", args: [11159580, ageId] });
    setLocalized(item, "description", { key: "unit_age_buff_desc", args: [11159580, ageId] });
    (item as Technology).effects?.forEach((e) => (e.select = { id: ["king"], class: [] }));
  },
});

workaround("Modify Bedouin scaling to be more descriptive", {
  predicate: (item) => item.attribName?.startsWith("upgrade_desert_units_") || false,
  mutator: async (item, { getItem, context }) => {
    const isCastle = item.attribName?.endsWith("_3");
    const age = isCastle ? 3 : 4;
    const ageId = isCastle ? 11181808 : 11181809;
    const base: Partial<Item> = {
      id: `upgrade-bedouin-${age}`,
      baseId: `upgrade-bedouin-${age}`,
      age,
      classes: [
        "abbasid_ha_01_upgrade",
        "military_upgrade",
        isCastle ? "scar_castle_age_upgrade" : "scar_imperial_age_upgrade",
        "scar_tiered_upgrade",
        "scar_unit_upgrade",
      ],
      icon: "units/bedouin-swordsman-1.png",
    };
    Object.assign(item, base);
    item.displayClasses = [];
    addDisplayClass(item, "Bedouin Scaling Technology");
    // One upgrade covers both units, so fill in both localized names
    const bothUnits = (text: string, locale: string) => text.replace("{units}", [11257443, 11257445].map((id) => getTranslation(id, [], locale)).join(" / "));
    setLocalized(item, "name", { key: "unit_age_name", args: ["{units}", ageId] });
    mutateLocalized(item, "name", bothUnits);
    setLocalized(item, "description", { key: "unit_age_damage_buff_desc", args: ["{units}", ageId] });
    mutateLocalized(item, "description", bothUnits);

    // The generic float property parsing can't be used, health_max and full_modifier are multipliers here
    const data: any = await context?.getData(`upgrade/${item.attribName!}`, context);
    const values = Object.fromEntries((data?.upgrade_bag?.float_properties ?? []).map((p) => [p.id, p.value]));
    for (const key of ["health_max", "melee_damage", "ranged_damage", "full_modifier"])
      if (typeof values[key] !== "number") throw new Error(`Missing ${key} in ${item.attribName}`);
    const swordsman = { id: ["bedouin-swordsman"] };
    const skirmisher = { id: ["bedouin-skirmisher"] };

    // full_modifier multiplies the unit's existing bonus damage each age, write it as the flat increase for this age
    const bonusDamage = (select: { id: string[] }): Modifier => {
      const modifier = (getItem?.(select.id[0]) as Unit | undefined)?.weapons[0]?.modifiers?.[0];
      if (!modifier) throw new Error(`Missing bonus damage on ${select.id[0]}`);
      const previous = modifier.value * Math.pow(values.full_modifier, age - 3);
      const value = Math.round(previous * (values.full_modifier - 1) * 100) / 100;
      return { property: modifier.property, select, target: modifier.target, effect: "change", value, type: "bonus" };
    };
    (item as Technology).effects = [
      { property: "hitpoints", select: { id: [...swordsman.id, ...skirmisher.id] }, effect: "multiply", value: values.health_max, type: "passive" },
      { property: "meleeAttack", select: swordsman, effect: "change", value: values.melee_damage, type: "passive" },
      { property: "rangedAttack", select: skirmisher, effect: "change", value: values.ranged_damage, type: "passive" },
      bonusDamage(swordsman),
      bonusDamage(skirmisher),
    ];
  },
});

workaround("Modify Militia cost to 20", {
  predicate: (item) => item.baseId == "militia",
  mutator: (item) => {
    item.costs = MILITIA_COSTS;
  },
});

workaround("Modify Militia scaling to be more descriptive", {
  predicate: (item) => item.attribName?.startsWith("upgrade_militia_") || false,
  mutator: (item) => {
    const isCastle = item.age == 3;
    const age = isCastle ? 3 : 4;
    const ageId = isCastle ? 11181808 : 11181809;
    const base: Partial<Item> = {
      id: `upgrade-militia-${age}`,
      baseId: `upgrade-militia-${age}`,
      classes: [
        "military_upgrade",
        "rus_upgrade",
        isCastle ? "scar_castle_age_upgrade" : "scar_imperial_age_upgrade",
        "scar_tiered_upgrade",
        "scar_unit_upgrade",
      ],
      icon: "units/militia-2.png",
    };
    Object.assign(item, base);
    item.displayClasses = [];
    addDisplayClass(item, { key: "militia_scaling_technology" });
    setLocalized(item, "name", { key: "unit_age_name", args: [11246217, ageId] });
    setLocalized(item, "description", { key: "unit_age_buff_desc", args: [11246217, ageId] });
    (item as Technology).effects = (item as Technology).effects
      ?.filter((e) => ["meleeAttack", "hitpoints", "fireAttack"].includes(e.property))
      .map((e) => ({ ...e, select: { id: ["militia"] } }));
  },
});

workaround("Highlight Khaganate units", {
  predicate: (item) => item.type === "unit" && item.civs[0] == "mo" && item.attribName?.startsWith("unit_khaganate")!,
  mutator: (item) => {
    const spawnCount = KHAGANTE_SPAWN_COUNTS[item.baseId];
    if (spawnCount > 1) {
      appendLocalized(item, "description", { key: "khaganate_spawns_count", args: [spawnCount] });
    } else {
      appendLocalized(item, "description", { key: "khaganate_spawns" });
    }
    item.age = 4;
    if (item.baseId != "huihui-pao") {
      transformLocalized(item, "name", { key: "khaganate_prefix" });
      item.id = `khaganate-${item.id}`;
      item.baseId = `khaganate-${item.baseId}`;
    }
    if (spawnCount > 1) (item as Unit).costs.popcap = spawnCount;
    addDisplayClass(item, { key: "khaganate_unit" });
  },
});

workaround("Remove Mongol lancer from Khaganate Palace (still lingering in attrib file)", {
  predicate: (item) => item.baseId == "lancer" && item.civs.includes("mo"),
  mutator: (item) => {
    item.producedBy = ["stable"];
    Object.freeze(item.producedBy);
  },
});

workaround("Remove china field constructed Siege Tower from Mongol tech tree (parsed from Khaganate Palace Guard)", {
  predicate: (item) => item.attribName === "unit_siege_tower_3_chi" && item.civs.includes("mo"),
  mutator: (item) => {
    (item as any)._skip = true;
  },
});

workaround("Apply Meinwerk 40% cost reduction bonus to unique meinwork technologies", {
  predicate: (item) => ["steel-barding", "riveted-chain-mail"].includes(item.baseId),
  mutator: (item) => {
    item.costs = discountCosts(item.costs, 0.6);
  },
});

workaround("Add Lumber Camp technologies to Japanese Kura Storehouse", {
  predicate: (item) =>
    item.civs.includes("ja") && (item.displayClasses[0]?.startsWith("Wood Gathering Technology") || item.displayClasses[0]?.startsWith("Woodcutting Technology")),
  mutator: (item) => {
    item.producedBy = ["kura-storehouse", "lumber-camp"];
    Object.freeze(item.producedBy);
  },
});

workaround("Add bannerman requirements", {
  predicate: (item) => item.type === "ability" && item.baseId.includes("bannerman-aura"),
  mutator: (item) => {
    item = item as Ability;
    item.activatedOn = [item.baseId.replace("ability-", "units/").replace("-aura", "") as any];
  },
});

workaround("Add Kabura-ya requirements", {
  predicate: (item) => item.type === "ability" && item.baseId.includes("kabura-ya"),
  mutator: (item) => {
    item = item as Ability;
    item.unlockedBy = ["technologies/kabura-ya-whistling-arrow"];
  },
});

workaround("Mention Shinobi heal passively in description", {
  predicate: (item) => item.type === "unit" && item.baseId === "shinobi",
  mutator: (item) => {
    item = item as Unit;
    appendLocalized(item, "description", { key: "heals_passively" });
  },
});

workaround("Modify Shinobi scaling to be more descriptive", {
  predicate: (item) => item.attribName?.startsWith("upgrade_unit_shinobi_") || false,
  mutator: (item) => {
    const isCastle = item.age == 3;
    const age = isCastle ? 3 : 4;
    const ageId = isCastle ? 11181808 : 11181809;
    const base: Partial<Item> = {
      id: `upgrade-shinobi-${age}`,
      baseId: `upgrade-shinobi-${age}`,
      classes: [
        "japanese_ha_sen_upgrade",
        "japanese_upgrade",
        "military_upgrade",
        isCastle ? "scar_castle_age_upgrade" : "scar_imperial_age_upgrade",
        "scar_tiered_upgrade",
        "scar_unit_upgrade",
      ],
      icon: "units/shinobi-2.png",
    };
    Object.assign(item, base);
    item.displayClasses = [];
    addDisplayClass(item, { key: "shinobi_scaling_technology" });
    setLocalized(item, "name", { key: "unit_age_name", args: [11247500, ageId] });
    setLocalized(item, "description", { key: "unit_age_damage_buff_desc", args: [11247500, ageId] });
    (item as Technology).effects = (item as Technology).effects
      ?.filter((e) => ["meleeAttack", "hitpoints", "fireAttack"].includes(e.property))
      .map((e) => ({ ...e, select: { id: ["shinobi"] } }));
  },
});

// –––– Misc –––– //

workaround("Change Mongol Superior Mobility type from upgrade to technology", {
  predicate: (item) => item.type === "upgrade" && item.attribName === "upgrade_unit_town_center_faster_packing_1_mon",
  mutator: (item) => {
    item = item as Technology;
    item.type = "technology";
    item.baseId = "superior-mobility";
    item.id = `${item.baseId}-${item.age}`;
    item.icon_src = undefined;
    item.icon = `technologies/${item.id}.png`;
  },
});

workaround("Change Mongol Improved Superior Mobility type from upgrade to technology", {
  predicate: (item) => item.type === "upgrade" && item.attribName === "upgrade_unit_town_center_faster_packing_1_improved_mon",
  mutator: (item) => {
    item = item as Technology;
    item.type = "technology";
    item.baseId = "superior-mobility-improved";
    item.id = `${item.baseId}-${item.age}`;
    item.icon_src = undefined;
    item.icon = `technologies/${item.id}.png`;
  },
});

workaround("Give capital town centers unique id and clear name", {
  predicate: (item) => item.attribName!.startsWith("building_town_center_capital_"),
  mutator: (item) => {
    setLocalized(item, "name", { key: "capital_town_center" });
    item.costs = NO_COSTS;
    item.baseId = "capital-town-center";
    item.id = "capital-town-center-1";
    item.icon_src = undefined;
    item.icon = 'buildings/capital-town-center.png';
  },
});

workaround("Remove costs from Mongol Khan", {
  predicate: (item) => item.baseId === "khan",
  mutator: (item) => {
    const { time } = item.costs;
    item.costs = { ...NO_COSTS, time };
  },
});

workaround("Rename Malian Scout to Warrior Scout", {
  predicate: (item) => item.civs.includes("ma") && item.baseId === "scout" && item.age > 1,
  mutator: (item) => {
    item.baseId = "warrior-scout";
    item.id = `${item.baseId}-${item.age}`;
  },
});

workaround("Prefix Malian Scout to Warrior Scout upgrade id so it does not clash with the Warrior Scout Unit", {
  predicate: (item) => item.type === "upgrade" && item.attribName === "upgrade_unit_scout_mal_2",
  mutator: (item) => {
    item = item as Upgrade;
    item.baseId = "upgrade-warrior-scout";
    item.id = `${item.baseId}-${item.age}`;
  },
});

// –––– Civ Bonuses –––– //

workaround("French Civ Bonus: 'Economic technology 30% cheaper.'", {
  predicate: (item) => item.civs.includes("fr") && item.attribName!.startsWith("upgrade_econ_"),
  mutator(item) {
    item.costs = discountCosts(item.costs, 0.7);
  },
});

workaround("French Civ Bonus: 'Faster Villager and Scout production per Age (10%, 10%, 15%, 20%).'", {
  predicate: (item) => item.civs.includes("fr") && (item.baseId === "villager" || item.baseId === "scout"),
  mutator(item) {
    if (item.age === 1) item.costs.time = Math.ceil(item.costs.time / (1 + 0.1));
    if (item.age === 2) item.costs.time = Math.ceil(item.costs.time / (1 + 0.1));
    if (item.age === 3) item.costs.time = Math.ceil(item.costs.time / (1 + 0.15));
    if (item.age === 4) item.costs.time = Math.ceil(item.costs.time / (1 + 0.2));
  },
});

workaround("French Civ Bonus: 'Melee damage techs are researched for free.'", {
  predicate: (item) => item.civs.includes("fr") && item.attribName!.startsWith("upgrade_melee_damage"),
  mutator(item) {
    item.costs = NO_COSTS;
  },
});

workaround("English Civ Bonus: 'Naval units are 10% cheaper.'", {
  predicate: (item) => item.civs.includes("en") && item.attribName!.startsWith("unit_naval_"),
  mutator(item) {
    item.costs = discountCosts(item.costs, 0.9);
  },
});

/* Removed workaround, coz devs changes the base values.
workaround("Chinese Civ Bonus: 'Villagers construct defenses 50% faster and all other buildings 100% faster.'", {
  predicate: (item) => item.civs.includes("ch") && item.attribName!.startsWith("building_") && !["stone-wall", "palisade-wall", "keep", "outpost"].includes(item.baseId), // walls have a custom balanced build time set
  mutator(item) {
    if (item.attribName!.startsWith("building_defense_")) item.costs.time = Math.ceil(item.costs.time / (1 + 0.5));
    else item.costs.time = Math.ceil(item.costs.time / (1 + 1));
  },
});*/

workaround("Chinese Civ Bonus: 'Docks work 20% faster.'", {
  predicate: (item) => item.civs.includes("ch") && item.attribName!.startsWith("unit_naval_"),
  mutator(item) {
    item.costs.time = Math.ceil(item.costs.time / (1 + 0.2));
  },
});

workaround("Chinese Civ Bonus: 'Chemistry technology granted for free when advancing to the Imperial Age (IV).'", {
  predicate: (item) => item.civs.includes("ch") && item.attribName!.startsWith("upgrade_siege_chemistry"),
  mutator(item) {
    item.costs = NO_COSTS;
  },
});

workaround("HRE Civ Bonus: 'Cost of emplacements on Outposts, Wall Towers, and Keeps reduced by 25%.':", {
  predicate: (item) => item.civs.includes("hr") && item.displayClasses?.includes("Weapon Emplacement"),
  mutator(item) {
    item.costs = discountCosts(item.costs, 0.75);
  },
});

// CIV SPECIFIC ICONS
workaround("Fixup Byzantines Mangudai icon", {
  ...overrideCivUniqueIcon((item) => item.civs.includes("by") && item.type === "unit" && item.baseId === "mangudai"),
});

workaround("Fixup Malian Scout icon", {
  ...overrideCivUniqueIcon((item) => item.type === "unit" && item.baseId === "scout" && !item.icon_src.includes("\\common\\")),
});

workaround("Fixup Villager icon", {
  ...overrideCivUniqueIcon((item) => item.type === "unit" && item.baseId === "villager" && !item.icon_src.includes("\\common\\")),
});

const scotHighlandPassives: Record<string, { age: 1 | 2 | 3 | 4; landmark: string; ageStringId: number; descId: number }> = {
  highland_landmark_1_sco: { age: 1, landmark: "abbey-of-the-isles", ageStringId: 11181807, descId: 11274737 },
  highland_landmark_2_sco: { age: 2, landmark: "tower-of-skye", ageStringId: 11181808, descId: 11274745 },
  highland_landmark_3_sco: { age: 3, landmark: "three-loch-lookout", ageStringId: 11181809, descId: 11274745 },
};

workaround("Scot Highland Landmark Passives", {
  predicate: (item) => item.type === "ability" && !!item.attribName && item.attribName in scotHighlandPassives,
  mutator: (item) => {
    item = item as Ability;
    const config = scotHighlandPassives[item.attribName!];
    setLocalized(item, "name", { key: "unit_age_name", args: [11274738, config.ageStringId] });
    setLocalized(item, "description", { id: config.descId, args: [50] });
    item.baseId = `ability-highland-landmark-${config.age}`;
    item.age = config.age;
    item.id = `${item.baseId}-${item.age}`;
    item.producedBy = [config.landmark];
    item.generatedBy = [`buildings/${config.landmark}`];
    item.costs = { ...NO_COSTS, popcap: 0 };
    item.active = "always";
    item.effects = [
      {
        property: "unknown",
        select: {
          id: [config.landmark, "mustering-hall"],
        },
        effect: "change",
        value: 0,
        type: "ability",
      },
    ];
  },
});

const scotLowlandPassives: Record<string, { age: 1 | 2 | 3 | 4; landmark: string; ageStringId: number; descId: number }> = {
  lowland_landmark_1_sco: { age: 1, landmark: "stone-of-destiny", ageStringId: 11181807, descId: 11274734 },
  lowland_landmark_2_sco: { age: 2, landmark: "snowdoun-gate", ageStringId: 11181808, descId: 11274739 },
  lowland_landmark_3_sco: { age: 3, landmark: "dhun-eideann", ageStringId: 11181809, descId: 11274739 },
};

workaround("Scot Lowland Landmark Passives", {
  predicate: (item) => item.type === "ability" && !!item.attribName && item.attribName in scotLowlandPassives,
  mutator: (item) => {
    item = item as Ability;
    const config = scotLowlandPassives[item.attribName!];
    setLocalized(item, "name", { key: "unit_age_name", args: [11274736, config.ageStringId] });
    setLocalized(item, "description", { id: config.descId, args: [50] });
    item.baseId = `ability-lowland-landmark-${config.age}`;
    item.age = config.age;
    item.id = `${item.baseId}-${item.age}`;
    item.producedBy = [config.landmark];
    item.generatedBy = [`buildings/${config.landmark}`];
    item.costs = { ...NO_COSTS, popcap: 0 };
    item.active = "always";
    item.effects = [
      {
        property: "unknown",
        select: {
          id: [config.landmark, "mustering-hall"],
        },
        effect: "change",
        value: 0,
        type: "ability",
      },
    ];
  },
});

workaround("Add Tower House to Emplacements", {
  predicate: (item) => item.type === "technology" && (item.baseId === "springald-emplacement" || item.baseId === "cannon-emplacement") && item.civs.includes("sco"),
  mutator: (item) => {
    item.producedBy ??= [];
    if (!item.producedBy.includes("tower-house")) {
      item.producedBy.push("tower-house");
      item.producedBy.sort((a, b) => a.localeCompare(b));
    }
  },
});

const scotHighlanderUnitIds = [
  "highland-archer",
  "gallowglass",
  "cateran",
  "tacksman",
];

workaround("Configure Tacksman Fear-Taic Aura", {
  predicate: (item) => item.type === "ability" && item.attribName === "tacksmen_damage_bonus_sco",
  mutator: (item) => {
    item = item as Ability;
    item.producedBy = ["tacksman"];
    item.generatedBy = ["units/tacksman"];
    item.active = "always";
    item.auraRange = 20;
    item.effects = [
      {
        property: "meleeAttack",
        select: {
          id: scotHighlanderUnitIds,
        },
        effect: "change",
        value: 1,
        type: "ability",
      },
      {
        property: "rangedAttack",
        select: {
          id: scotHighlanderUnitIds,
        },
        effect: "change",
        value: 1,
        type: "ability",
      },
    ];
  },
});

workaround("Configure Ghillie Stealth Ability", {
  predicate: (item) => item.type === "ability" && item.attribName === "activate_ghillie_stealth_sco",
  mutator: (item) => {
    item = item as Ability;
    setLocalized(item, "name", 11273657);
    setLocalized(item, "description", 11273656);
    item.producedBy = ["scout"];
    item.active = "toggle";
    item.effects = [
      {
        property: "unknown",
        select: { id: ["scout"] },
        effect: "change",
        value: 0,
        type: "ability",
      },
    ];
  },
});

workaround("Configure Stone of Destiny Kings Blessing Aura", {
  predicate: (item) => item.type === "ability" && item.attribName === "stone_of_destiny_bonus_sco",
  mutator: (item) => {
    item = item as Ability;
    setLocalized(item, "name", 11273638);
    setLocalized(item, "description", { id: 11273637, args: [15] });
    item.producedBy = ["stone-of-destiny"];
    item.generatedBy = ["buildings/stone-of-destiny"];
    item.active = "always";
    item.effects = [
      {
        property: "attackSpeed",
        select: { class: [["infantry"]] },
        effect: "change",
        value: 15,
        type: "ability",
      },
      {
        property: "unknown",
        select: { id: ["stone-of-destiny"] },
        effect: "change",
        value: 0,
        type: "ability",
      },
    ];
  },
});

workaround("Configure Abbey of the Isles Saint's Relic Abilities", {
  predicate: (item) =>
    item.type === "ability" &&
    (item.attribName === "abbey_of_the_isles_healing_aura_sco" || item.attribName === "abbey_of_the_isles_relic_mover_sco"),
  mutator: (item) => {
    item = item as Ability;
    item.generatedBy = ["buildings/abbey-of-the-isles"];
    item.effects = [
      {
        property: "unknown",
        select: { id: ["abbey-of-the-isles"] },
        effect: "change",
        value: 0,
        type: "ability",
      },
    ];
  },
});

const scotMusteringHallUnits = [
  "kirkman",
  "tacksman",
  "cateran",
  "highland-archer",
  "pikeman",
  "gallowglass",
  "border-reiver",
  "mangonel",
];

workaround("Add Mustering Hall to Scots Units producedBy", {
  predicate: (item) => item.type === "unit" && scotMusteringHallUnits.includes(item.baseId) && item.civs.includes("sco"),
  mutator: (item) => {
    item.producedBy ??= [];
    if (!item.producedBy.includes("mustering-hall")) {
      item.producedBy.push("mustering-hall");
      item.producedBy.sort((a, b) => a.localeCompare(b));
    }
  },
});

workaround("Configure Fishpond Relocate Ability", {
  predicate: (item) => item.type === "ability" && item.attribName === "fish_pond_relocate_sco",
  mutator: (item) => {
    item = item as Ability;
    item.producedBy = ["fishpond"];
    item.effects = [
      {
        property: "unknown",
        select: { id: ["fishpond"] },
        effect: "change",
        value: 0,
        type: "ability",
      },
    ];
  },
});

const vikingInfantryUnitIds = [
  "archer",
  "berserker",
  "crossbowman",
  "handcannoneer",
  "man-at-arms",
  "shield-maiden",
  "spearman",
];

workaround("Configure Viking Living Off The Land Ability", {
  predicate: (item) => item.type === "ability" && item.attribName === "living_off_land_vik",
  mutator: (item) => {
    item = item as Ability;
    setLocalized(item, "name", 11273148);
    setLocalized(item, "description", { id: 11273149, args: [1, 3, 0.4] });
    item.producedBy = vikingInfantryUnitIds;
    item.active = "manual";
    item.effects = [
      {
        property: "unknown",
        select: {
          id: vikingInfantryUnitIds,
          class: [["infantry"]],
        },
        effect: "change",
        value: 0,
        type: "ability",
      },
    ];
  },
});

workaround("Configure Rikets Nyckel Castle Passive Ability", {
  predicate: (item) => item.type === "ability" && item.attribName === "rikets_castle_behavior_vik",
  mutator: (item) => {
    item = item as Ability;
    setLocalized(item, "name", 11273289);
    setLocalized(item, "description", { id: 11273321, args: [10, 50, 10] });
    item.baseId = "ability-rikets-nyckel-castle";
    item.age = 3;
    item.id = `${item.baseId}-${item.age}`;
    item.icon_src = undefined;
    item.icon = "buildings/rikets-nyckel-castle-3.png";
    item.producedBy = ["rikets-nyckel-castle"];
    item.active = "always";
    item.effects = [
      {
        property: "unknown",
        select: { id: ["rikets-nyckel-castle"] },
        effect: "change",
        value: 0,
        type: "ability",
      },
    ];
  },
});

workaround("Configure Baugr Fort Production Ability", {
  predicate: (item) => item.type === "ability" && item.attribName === "baugr_fort_production_vik",
  mutator: (item) => {
    item = item as Ability;
    setLocalized(item, "name", 11273291);
    setLocalized(item, "description", { id: 11273292, args: [25] });
    item.producedBy = ["baugr-fort"];
    item.active = "always";
    item.effects = [
      {
        property: "unknown",
        select: { id: ["baugr-fort"] },
        effect: "change",
        value: 0,
        type: "ability",
      },
    ];
  },
});

const vikingDamageArmorTechs: Record<string, { age: 1 | 2 | 3 | 4 }> = {
  damage_1_vik: { age: 2 },
  damage_2_vik: { age: 3 },
  damage_3_vik: { age: 4 },
  armor_1_vik: { age: 2 },
  armor_2_vik: { age: 3 },
  armor_3_vik: { age: 4 },
};

workaround("Change Viking Damage and Armor to Technology", {
  predicate: (item) => item.type === "ability" && !!item.attribName && item.attribName in vikingDamageArmorTechs,
  mutator: (item) => {
    const config = vikingDamageArmorTechs[item.attribName!];
    item.type = "technology";
    item.baseId = item.baseId.replace(/^ability-/, "");
    item.age = config.age;
    item.id = `${item.baseId}-${item.age}`;
    item.producedBy = ["longhouse"];
    item.classes = ["technology", "blacksmith"];
    item.displayClasses = [];
    addDisplayClass(item, "Blacksmith Technology");
  },
});

workaround("Change Viking Sagas to Technology", {
  predicate: (item) =>
    item.type === "ability" &&
    !!item.attribName &&
    item.attribName.startsWith("saga_") &&
    item.attribName.endsWith("_info_vik"),
  mutator: async (item, { context }) => {
    item.type = "technology";
    item.baseId = item.baseId.replace(/^ability-/, "");
    if (!item.baseId.endsWith("-saga")) item.baseId += "-saga";
    item.id = `${item.baseId}-1`;
    item.age = 1;
    item.producedBy = ["saga-pillars"];
    item.classes = ["technology", "saga"];
    item.displayClasses = [];
    addDisplayClass(item, "Saga");
    item.costs = { ...NO_COSTS, popcap: 0 };

    // Dynamically copy completion requirements and reward description from the unlock ability's help_text_formatter
    const unlockAttribName = item.attribName!.replace(/^saga_/, "unlock_").replace(/_info_vik$/, "_saga_vik");
    const unlockFile = `abilities/timed_abilities/vikings/sagas/${unlockAttribName}`;
    try {
      if (context) {
        const unlockData = await context.getData(unlockFile, context);
        const htf = unlockData?.extensions?.[0]?.ui_info?.help_text_formatter;
        if (htf?.formatter) {
          setLocalized(item, "description", {
            id: htf.formatter,
            args: htf.formatter_arguments ?? [],
          });
        }
      }
    } catch {
      // Keep existing description if unlock file not found
    }
  },
});

workaround("Add Valdemar Castle to Danevirke", {
  predicate: (item) => item.type === "technology" && item.baseId === "danevirke",
  mutator: (item) => {
    item.producedBy ??= [];
    if (!item.producedBy.includes("valdemar-castle")) {
      item.producedBy.push("valdemar-castle");
      item.producedBy.sort((a, b) => a.localeCompare(b));
    }
  },
});

const MILITIA_COSTS = generateCosts({ food: 20 });

function discountCosts(costs: Item["costs"], discount: number) {
  const newCosts = {
    food: Math.ceil(costs.food * discount),
    wood: Math.ceil(costs.wood * discount),
    stone: Math.ceil(costs.stone * discount),
    gold: Math.ceil(costs.gold * discount),
  };
  return {
    ...costs,
    ...newCosts,
    total: newCosts.gold + newCosts.wood + newCosts.food + newCosts.stone,
    popcap: costs.popcap,
    time: costs.time,
  };
}

function generateCosts(costs: Partial<Item["costs"]>, addTo: Item["costs"] = NO_COSTS) {
  const newCosts = Object.entries(addTo).reduce((acc, [key, value]) => ({ ...acc, [key]: value + (costs[key] || 0) }), {} as Item["costs"]);
  newCosts.total = newCosts.gold + newCosts.wood + newCosts.food + newCosts.stone + (newCosts.oliveoil ?? 0) + (newCosts.silver ?? 0);
  return newCosts;
}

function overrideAge(ids: string[], age: number, civs?: string[]) {
  return {
    predicate: (item) => ids.includes(item.baseId) && (!civs || item.civs.some((c) => civs.includes(c))),
    mutator(item) {
      item.age = age;
      item.id = item.id.split("-").slice(0, -1).join("-") + "-" + age;
    },
  };
}

function overrideCivUniqueIcon(ids: string[]);
function overrideCivUniqueIcon(predicate: Function);
function overrideCivUniqueIcon(ids_or_pred: string[] | Function) {
  if (ids_or_pred instanceof Function) {
    return {
      predicate: ids_or_pred,
      mutator(item) {
        if (item.icon) {
          const civConfig = CIVILIZATIONS[item.civs[0]];
          item.icon = item.icon.replace(/^(\w+\/)/, "$1" + civConfig.slug + "\/");
        }
      }
    }
  }
}

const scotMusterUnitMapping: Record<string, string[]> = {
  muster_lowlanders_age2_sco: ["units/pikeman"],
  muster_highlanders_age2_sco: ["units/cateran"],
  muster_highlanders_age4_sco: ["units/highland-archer"],
  muster_highlanders_age3_sco: ["units/gallowglass"],
  muster_reivers_sco: ["units/border-reiver"],
  muster_mangonel_sco: ["units/mangonel"],
  muster_tacksmen_sco: ["units/tacksman"],
  muster_navy_age4_sco: ["units/galley", "units/hulk", "units/carrack"],
};

workaround("Configure Scots Royal Summons at Three Loch Lookout", {
  predicate: (item) => item.type === "technology" && !!item.attribName && item.attribName in scotMusterUnitMapping,
  mutator: async (item, { context }) => {
    const unitItems = scotMusterUnitMapping[item.attribName!];
    const data: any = await context?.getData(`upgrade/${item.attribName!}`, context);
    const args: number[] = data?.upgrade_bag?.ui_info?.help_text_formatter?.formatter_arguments ?? [];
    item.recruits = unitItems.map((unitItem, index) => ({
      item: unitItem,
      count: args[index] ?? 1,
    }));

    item.producedBy ??= [];
    if (item.attribName !== "muster_navy_age4_sco" && !item.producedBy.includes("mustering-hall")) {
      item.producedBy.push("mustering-hall");
    }
    if (!item.producedBy.includes("three-loch-lookout")) {
      item.producedBy.push("three-loch-lookout");
    }
    item.producedBy.sort((a, b) => a.localeCompare(b));

    item.displayClasses = ["Royal Summon"];
    item.classes = ["technology", "summon"];
  },
});

workaround("Set Tughlaq Worker Elephant age to 1", {
  ...overrideAge(["worker-elephant"], 1, ["tug"]),
});

workaround("Add Worker Elephant as producedBy for Tughlaq Worker Elephant technologies", {
  predicate: (item) =>
    item.type === "technology" &&
    item.civs.includes("tug") &&
    [
      "upgrade_econ_resource_harvest_dropoff_2_sul_ha_tug",
      "upgrade_econ_resource_harvest_dropoff_3_sul_ha_tug",
      "upgrade_econ_resource_harvest_dropoff_4_sul_ha_tug",
      "upgrade_unit_town_center_wheelbarrow_1_sul_ha_tug",
      "upgrade_scout_forester_sul_ha_tug",
      "upgrade_econ_villager_hunting_gear_1_sul_ha_tug",
      "upgrade_econ_resource_wood_fell_rate_1_sul_ha_tug",
      "upgrade_siege_supplies_sul_ha_tug",
    ].includes(item.attribName!),
  mutator: (item) => {
    item.producedBy = ["worker-elephant"];
  },
});

workaround("Configure Tughlaq Field Repair Site ability", {
  predicate: (item) => item.type === "ability" && item.attribName === "siege_supplies_sul_ha_tug",
  mutator: (item) => {
    const ability = item as Ability;
    ability.age = 4;
    ability.id = `${ability.baseId}-4`;
    ability.producedBy = ["worker-elephant"];
    ability.activatedOn = ["units/worker-elephant"];
    ability.unlockedBy = ["technologies/field-repair-site"];
  },
});

export type WorkaroundContext = {
  parent?: Item;
  getItem?: (query: string) => Item | undefined;
  context?: RunContext;
};

interface Override {
  predicate: (item: ItemType) => boolean;
  mutator: (item: ItemType, context: WorkaroundContext) => any;
  validator?: (item: ItemType) => boolean;
  callContext?: string;
}

function workaround(description: string, override: Override) {
  override.callContext = captureCallContext(1);
  workarounds.set(description, override);
}

console.log(`Total workarounds: ${workarounds.size}`);
export { workarounds };
