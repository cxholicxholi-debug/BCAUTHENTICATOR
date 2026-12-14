// Every directory entry. The settings registry and the embed builder both read this file.
// An entry only shows if it has at least one link set.
// Field keys per entry: <id>Name, <id>Discord, <id>Roblox, <id>Game, <id>Rules

const LINK_TYPES = {
  discord: { label: "Discord link", text: "Discord Server",    icon: "discord" },
  roblox:  { label: "Roblox link",  text: "Roblox Group",      icon: "roblox" },
  game:    { label: "Game link",    text: "Link to Main Game", icon: "roblox" },
  rules:   { label: "Rules link",   text: "Community Rules",   icon: "link" },
};

const DIRECTORIES = [
  {
    id: "community",
    section: "directoryCommunity",
    name: "Community",
    title: "COMMUNITY DIRECTORY",
    desc: "The Community Directory provides quick access to essential community resources, including the server rules, the moderation server, and the main Roblox group, along with other important links.",
    entries: [
      { id: "bc",    short: "BC",    name: "British Columbia", links: ["roblox", "discord", "game"] },
      { id: "staff", short: "Staff", name: "Community Staff",  links: ["discord", "rules"] },
    ],
  },
  {
    id: "government",
    section: "directoryGovernment",
    name: "Government",
    title: "GOVERNMENT DIRECTORY",
    desc: "The Government Directory serves as a centralized hub for official government resources, featuring links to the City Council, courts, Chamber of Commerce, government server, Attorney General's Office, and other governmental bodies.",
    entries: [
      { id: "govHouse",    short: "Govt House",  name: "BC Centralized Government House",  links: ["discord", "roblox"] },
      { id: "transport",   short: "Transport",   name: "Ministry of Transportation",       links: ["discord", "roblox"] },
      { id: "economy",     short: "Economy",     name: "Ministry of Economic Development", links: ["discord", "roblox"] },
      { id: "justice",     short: "Justice",     name: "Ministry of Justice",              links: ["discord", "roblox"] },
      { id: "legislature", short: "Legislature", name: "BC Legislative Assembly",          links: ["discord", "roblox"] },
      { id: "courts",      short: "Courts",      name: "BC Provincial Courts",             links: ["discord", "roblox"] },
      { id: "health",      short: "Health",      name: "BC Emergency Health Services",     links: ["discord", "roblox"] },
    ],
  },
  {
    id: "departments",
    section: "directoryDepartments",
    name: "Departments",
    title: "DEPARTMENT DIRECTORY",
    desc: "The Department Directory contains direct links to public service departments and law enforcement agencies, making it easy to access official departmental resources and information.",
    entries: [
      { id: "fire",         short: "Fire",         name: "Vancouver Fire & Rescue Services", links: ["discord", "roblox"] },
      { id: "conservation", short: "Conservation", name: "BC Conservation Service",          links: ["discord", "roblox"] },
      { id: "sheriff",      short: "Sheriff",      name: "BC Sheriff Service",               links: ["discord", "roblox"] },
      { id: "corrections",  short: "Corrections",  name: "Correctional Service",             links: ["discord", "roblox"] },
      { id: "armed",        short: "Armed Forces", name: "Canadian Armed Forces",            links: ["discord", "roblox"] },
      { id: "rcmp",         short: "RCMP",         name: "Royal Canadian Mounted Police",    links: ["discord", "roblox"] },
      { id: "vpd",          short: "VPD",          name: "Vancouver Police Department",      links: ["discord", "roblox"] },
      { id: "bcaa",         short: "BCAA",         name: "BC Automobile Association",        links: ["discord", "roblox"] },
    ],
  },
];

const NOTE = {
  title: "IMPORTANT NOTE",
  text: "Note that only official government institutions, departments, agencies, and government-owned entities are included. Private businesses or independent organizations are not listed unless they are state-owned. If you find any of the links in this directory are invalid, outdated, or not working, please notify a member of Community Staff. A member of Community Oversight will review the issue and ensure the directory is corrected promptly.",
};

const DEFAULT_COLOR = 0x28457a;
const DEFAULT_NOTE_COLOR = 0xb9482f;

const fieldKey = (id, kind) => id + kind[0].toUpperCase() + kind.slice(1);

module.exports = { LINK_TYPES, DIRECTORIES, NOTE, DEFAULT_COLOR, DEFAULT_NOTE_COLOR, fieldKey };