export interface OmfPaletteToken {
  key: string;
  barHex: string;
  badgeClass: string;
  activeTabClass: string;
  countBadgeActiveClass: string;
}

const PALETTE: Record<string, OmfPaletteToken> = {
  // ØMF Klassisk Konsernblå (#02547B)
  classicBlue: {
    key: 'classicBlue',
    barHex: '#02547B',
    badgeClass:
      'bg-[#E6EFF5] text-[#024A6D] border border-[#02547B]/20 dark:bg-[#0E314A] dark:text-[#7CC8F2] dark:border-[#7CC8F2]/25',
    activeTabClass: 'border-[#02547B] text-[#02547B] dark:border-[#7CC8F2] dark:text-[#7CC8F2]',
    countBadgeActiveClass: 'bg-[#02547B]/12 text-[#024A6D] dark:bg-[#7CC8F2]/20 dark:text-[#7CC8F2]',
  },

  // ØMF Cyan (#009DE0)
  cyan: {
    key: 'cyan',
    barHex: '#009DE0',
    badgeClass:
      'bg-[#E6F5FC] text-[#005E8A] border border-[#009DE0]/22 dark:bg-[#0B354D] dark:text-[#5CC8F8] dark:border-[#5CC8F8]/25',
    activeTabClass: 'border-[#0077AC] text-[#005E8A] dark:border-[#009DE0] dark:text-[#5CC8F8]',
    countBadgeActiveClass: 'bg-[#009DE0]/15 text-[#005E8A] dark:bg-[#009DE0]/25 dark:text-[#5CC8F8]',
  },

  // ØMF Petrol / Teal (#0A4660)
  teal: {
    key: 'teal',
    barHex: '#0A4660',
    badgeClass:
      'bg-[#E7F0F3] text-[#0A4660] border border-[#0A4660]/20 dark:bg-[#0F3344] dark:text-[#7CD4F0] dark:border-[#7CD4F0]/25',
    activeTabClass: 'border-[#0A4660] text-[#0A4660] dark:border-[#7CD4F0] dark:text-[#7CD4F0]',
    countBadgeActiveClass: 'bg-[#0A4660]/12 text-[#0A4660] dark:bg-[#7CD4F0]/20 dark:text-[#7CD4F0]',
  },

  // ØMF Skoggrønn (#4D8367)
  green: {
    key: 'green',
    barHex: '#4D8367',
    badgeClass:
      'bg-[#EAF3EE] text-[#28583F] border border-[#4D8367]/25 dark:bg-[#133627] dark:text-[#86EFAC] dark:border-[#86EFAC]/25',
    activeTabClass: 'border-[#4D8367] text-[#28583F] dark:border-[#86EFAC] dark:text-[#86EFAC]',
    countBadgeActiveClass: 'bg-[#4D8367]/15 text-[#28583F] dark:bg-[#86EFAC]/20 dark:text-[#86EFAC]',
  },

  // ØMF Gull / Oker (#B49917)
  gold: {
    key: 'gold',
    barHex: '#B49917',
    badgeClass:
      'bg-[#FAF5DF] text-[#685605] border border-[#B49917]/30 dark:bg-[#352E10] dark:text-[#FDE047] dark:border-[#FDE047]/25',
    activeTabClass: 'border-[#967E10] text-[#685605] dark:border-[#FDE047] dark:text-[#FDE047]',
    countBadgeActiveClass: 'bg-[#B49917]/18 text-[#685605] dark:bg-[#FDE047]/20 dark:text-[#FDE047]',
  },

  // ØMF Sennepsgul (#DBBC1F)
  mustard: {
    key: 'mustard',
    barHex: '#DBBC1F',
    badgeClass:
      'bg-[#FCF7DF] text-[#695600] border border-[#DBBC1F]/35 dark:bg-[#38300E] dark:text-[#FACC15] dark:border-[#FACC15]/25',
    activeTabClass: 'border-[#A68B0A] text-[#695600] dark:border-[#FACC15] dark:text-[#FACC15]',
    countBadgeActiveClass: 'bg-[#DBBC1F]/22 text-[#695600] dark:bg-[#FACC15]/20 dark:text-[#FACC15]',
  },

  // ØMF Teglrød / Burgunder (#821D1C)
  red: {
    key: 'red',
    barHex: '#821D1C',
    badgeClass:
      'bg-[#FBEBEB] text-[#821D1C] border border-[#821D1C]/22 dark:bg-[#3D181B] dark:text-[#FCA5A5] dark:border-[#FCA5A5]/25',
    activeTabClass: 'border-[#821D1C] text-[#821D1C] dark:border-[#FCA5A5] dark:text-[#FCA5A5]',
    countBadgeActiveClass: 'bg-[#821D1C]/12 text-[#821D1C] dark:bg-[#FCA5A5]/20 dark:text-[#FCA5A5]',
  },

  // ØMF Varm Betonggrå / Sandstein (#B6B29E)
  warmGray: {
    key: 'warmGray',
    barHex: '#9A957E',
    badgeClass:
      'bg-[#F2F0E8] text-[#4A4739] border border-[#B6B29E]/45 dark:bg-[#292D31] dark:text-[#E2DFD2] dark:border-[#B6B29E]/30',
    activeTabClass: 'border-[#6E6A58] text-[#4A4739] dark:border-[#E2DFD2] dark:text-[#E2DFD2]',
    countBadgeActiveClass: 'bg-[#B6B29E]/28 text-[#4A4739] dark:bg-[#E2DFD2]/18 dark:text-[#E2DFD2]',
  },

  // ØMF Marine (#1E3A52 / #011627)
  marine: {
    key: 'marine',
    barHex: '#1E3A52',
    badgeClass:
      'bg-[#EAEFF4] text-[#163046] border border-[#1E3A52]/20 dark:bg-[#162E45] dark:text-[#CBD5E1] dark:border-[#CBD5E1]/22',
    activeTabClass: 'border-[#163046] text-[#163046] dark:border-[#CBD5E1] dark:text-[#CBD5E1]',
    countBadgeActiveClass: 'bg-[#1E3A52]/12 text-[#163046] dark:bg-[#CBD5E1]/18 dark:text-[#CBD5E1]',
  },
};

export function getOmfProjectTypeStyle(projectType?: string | null): OmfPaletteToken {
  const norm = (projectType || '').trim().toLowerCase();

  if (norm.includes('beredskap') || norm.includes('brann') || norm.includes('politi')) {
    return PALETTE.red;
  }
  if (norm.includes('industri') || norm.includes('lager') || norm.includes('spesial') || norm.includes('flyplass')) {
    return PALETTE.warmGray;
  }
  if (norm.includes('helse') || norm.includes('omsorg') || norm.includes('miljø')) {
    return PALETTE.green;
  }
  if (norm.includes('barnehage') || norm.includes('fritid')) {
    return PALETTE.mustard;
  }
  if (norm.includes('forretning') || norm.includes('handel') || norm.includes('hotell')) {
    return PALETTE.gold;
  }
  if (norm === 'bolig og næring' || norm.includes('næring')) {
    return PALETTE.teal;
  }
  if (norm.includes('bolig')) {
    return PALETTE.cyan;
  }
  if (norm.includes('skole') || norm.includes('utdanning') || norm.includes('offentlig')) {
    return PALETTE.classicBlue;
  }
  if (norm.includes('kontor')) {
    return PALETTE.marine;
  }

  return PALETTE.classicBlue;
}

export function getOmfTagCategoryStyle(category?: string | null): OmfPaletteToken {
  const prefix = (category || '').trim().slice(0, 2).toUpperCase();
  switch (prefix) {
    case 'A)':
      return PALETTE.gold; // Tomt, adkomst og logistikk
    case 'B)':
      return PALETTE.teal; // Drift, naboer og omgivelser
    case 'C)':
      return PALETTE.warmGray; // Grunn, geoteknikk og ytre forhold
    case 'D)':
      return PALETTE.mustard; // Eksisterende bygg, ombygging og usikkerhet
    case 'E)':
      return PALETTE.cyan; // Teknisk kompleksitet og grensesnitt
    case 'F)':
      return PALETTE.red; // HMS, sikkerhet og sikring
    case 'G)':
      return PALETTE.classicBlue; // Produksjon, montasje og byggemetode
    case 'H)':
      return PALETTE.green; // Krav, miljø og fremdriftsregime
    default:
      return PALETTE.teal;
  }
}
