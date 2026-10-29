// Central configuration for Project Reference PDF layouts.
// Keeps the Classic ØMF corporate layout active while preserving the Modern ØMF profile "on hold".

export type AreaUnitType = 'BRA' | 'BTA' | 'NONE';

export type ContractValueMode = 'NOMINAL' | 'INDEXED' | 'BOTH';

/**
 * Official Statistics Norway (SSB) Construction Cost Index (Tabell 08651, Byggekostnadsindeks i alt, 2015 = 100).
 * Used to index-regulate historical nominal contract sums from completion year to current 2026 level.
 */
export const SSB_INDEX_REFERENCE_YEAR = 2026;
export const SSB_INDEX_REFERENCE_VALUE = 160.3; // SSB 08651 (2026)

export const SSB_ANNUAL_CONSTRUCTION_INDEX: Record<number, number> = {
    2010: 85.83,
    2011: 88.97,
    2012: 91.75,
    2013: 94.38,
    2014: 97.52,
    2015: 100.02,
    2016: 102.47,
    2017: 105.25,
    2018: 108.73,
    2019: 111.62,
    2020: 114.27,
    2021: 124.25,
    2022: 135.13,
    2023: 141.13,
    2024: 146.39,
    2025: 152.72,
    2026: 160.3,
};

export type ClassicLayoutId =
    | 'classic_auto'
    | 'classic_3_left'
    | 'classic_3_right'
    | 'classic_1_wide'
    | 'classic_2_side'
    | 'classic_2_left';

export type ModernLayoutId =
    | 'standard'
    | 'bottomHeavy'
    | 'twoColumn'
    | 'gallery'
    | 'standard_old'
    | 'standard_single_image'
    | 'standard_2'
    | 'standard_3';

export type ProjectPdfLayoutId = ClassicLayoutId | ModernLayoutId;

export interface PdfLayoutDefinition {
    id: ProjectPdfLayoutId;
    label: string;
    description: string;
    generation: 'classic' | 'modern';
}

/**
 * Global feature flag: set NEXT_PUBLIC_ENABLE_MODERN_PDF_LAYOUTS="true"
 * when the organization officially adopts the new ØMF reference sheet design.
 */
export const ENABLE_MODERN_PDF_BY_DEFAULT =
    process.env.NEXT_PUBLIC_ENABLE_MODERN_PDF_LAYOUTS === 'true';

export const DEFAULT_PDF_LAYOUT: ProjectPdfLayoutId = ENABLE_MODERN_PDF_BY_DEFAULT
    ? 'standard'
    : 'classic_auto';

export const CLASSIC_OMF_LAYOUTS: PdfLayoutDefinition[] = [
    {
        id: 'classic_auto',
        label: 'Dagens ØMF-mal (Automatisk)',
        description: 'Tilpasser 1, 2 eller 3 bilder automatisk etter utvalg',
        generation: 'classic',
    },
    {
        id: 'classic_3_left',
        label: '3 bilder – hovedbilde venstre',
        description: 'Stort bilde venstre + 2 stablet høyre (standard ØMF)',
        generation: 'classic',
    },
    {
        id: 'classic_3_right',
        label: '3 bilder – hovedbilde høyre',
        description: '2 stablet venstre + stort bilde høyre',
        generation: 'classic',
    },
    {
        id: 'classic_1_wide',
        label: '1 bilde – breddeformat',
        description: 'Ett stort bilde i full bredde over tekst og fakta',
        generation: 'classic',
    },
    {
        id: 'classic_2_side',
        label: '2 bilder – side om side',
        description: 'To bilder ved siden av hverandre i full bredde',
        generation: 'classic',
    },
    {
        id: 'classic_2_left',
        label: '2 bilder – stablet venstre',
        description: 'To bilder over hverandre til venstre, fakta til høyre',
        generation: 'classic',
    },
];

export const MODERN_OMF_LAYOUTS: PdfLayoutDefinition[] = [
    {
        id: 'standard',
        label: 'Ny profil – Standard',
        description: 'Sidepanel med fakta (marineblå + lime)',
        generation: 'modern',
    },
    {
        id: 'bottomHeavy',
        label: 'Ny profil – Oppe og nede',
        description: 'Bilder øverst, tekst og fakta i bunn',
        generation: 'modern',
    },
    {
        id: 'twoColumn',
        label: 'Ny profil – To kolonner',
        description: 'Delt visning (50/50 bilde og fakta)',
        generation: 'modern',
    },
    {
        id: 'gallery',
        label: 'Ny profil – Bildegalleri',
        description: 'Fokus på opptil 4 bilder i rutenett',
        generation: 'modern',
    },
];

export function isModernLayout(layout?: string): boolean {
    if (!layout) return false;
    return !layout.startsWith('classic_');
}

export function resolveClassicLayout(
    layout: ClassicLayoutId | string,
    imageCount: number
): Exclude<ClassicLayoutId, 'classic_auto'> {
    if (
        layout === 'classic_3_left' ||
        layout === 'classic_3_right' ||
        layout === 'classic_1_wide' ||
        layout === 'classic_2_side' ||
        layout === 'classic_2_left'
    ) {
        return layout;
    }
    if (imageCount <= 1) return 'classic_1_wide';
    if (imageCount === 2) return 'classic_2_side';
    return 'classic_3_left';
}

/**
 * Clean excess whitespace from imported PDF titles while preserving intentional case
 * in parenthetical subtitles like "OSL UNSØ (råbygg/ tett bygg)".
 */
export function formatClassicTitle(rawName?: string | null): string {
    if (!rawName) return '';
    const cleaned = rawName.replace(/\s+/g, ' ').trim();
    const parenIdx = cleaned.indexOf('(');
    if (parenIdx > 0) {
        const mainPart = cleaned.slice(0, parenIdx).toUpperCase();
        const restPart = cleaned.slice(parenIdx);
        return `${mainPart}${restPart}`;
    }
    return cleaned.toUpperCase();
}

/**
 * Format area with Norwegian dot thousands separator (e.g. "29.800 m² (BRA)").
 */
export function formatNorwegianArea(
    areaM2?: number | string | null,
    areaUnit?: AreaUnitType | string | null
): string | null {
    if (areaM2 === null || areaM2 === undefined || areaM2 === '') return null;
    const numeric = typeof areaM2 === 'number' ? areaM2 : Number(String(areaM2).replace(/\s+/g, ''));
    if (Number.isNaN(numeric) || numeric <= 0) return null;

    const formattedNumber = String(Math.round(numeric)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const unit = (areaUnit || 'BRA').toUpperCase();
    if (unit === 'NONE') {
        return `${formattedNumber} m²`;
    }
    return `${formattedNumber} m² (${unit})`;
}

/**
 * Format MNOK without trailing ".0" for whole numbers, and with Norwegian comma for decimals
 * (e.g. 285.0 -> "285 MNOK", 121.6 -> "121,6 MNOK").
 */
export function formatNorwegianMnok(val?: number | string | null): string | null {
    if (val === null || val === undefined || val === '') return null;
    const numeric = typeof val === 'number' ? val : Number(String(val).replace(',', '.'));
    if (Number.isNaN(numeric) || numeric <= 0) return null;

    const isWhole = Math.abs(numeric - Math.round(numeric)) < 0.001;
    const formatted = isWhole
        ? String(Math.round(numeric))
        : numeric.toFixed(1).replace(/\.0$/, '').replace('.', ',');
    return `${formatted} MNOK`;
}

/**
 * Extract the completion year (or latest stated year) from a project's time_frame string
 * (e.g. "2023 – 2024" -> 2024, "Juni 2022 – mai 2024" -> 2024, "2023 – d.d." -> 2023).
 */
export function extractCompletionYear(timeFrame?: string | null): number | null {
    if (!timeFrame) return null;
    const matches = timeFrame.match(/\b(19\d{2}|20\d{2})\b/g);
    if (!matches || matches.length === 0) return null;
    const years = matches.map((m) => Number(m)).filter((y) => !Number.isNaN(y));
    return years.length > 0 ? Math.max(...years) : null;
}

export interface ContractValueSummary {
    nominalMnok: number;
    nominalFormatted: string;
    indexedMnok: number;
    indexedFormatted: string;
    completionYear: number | null;
    referenceYear: number;
    factor: number;
    percentIncrease: number;
    isAdjusted: boolean;
}

/**
 * Compute both nominal and SSB index-regulated contract values (MNOK) for a project.
 */
export function getContractValueSummary(
    nominalVal?: number | string | null,
    timeFrame?: string | null
): ContractValueSummary | null {
    if (nominalVal === null || nominalVal === undefined || nominalVal === '') return null;
    const numeric =
        typeof nominalVal === 'number' ? nominalVal : Number(String(nominalVal).replace(',', '.'));
    if (Number.isNaN(numeric) || numeric <= 0) return null;

    const nominalFormatted = formatNorwegianMnok(numeric) || `${numeric} MNOK`;
    const completionYear = extractCompletionYear(timeFrame);

    if (!completionYear || completionYear >= SSB_INDEX_REFERENCE_YEAR) {
        return {
            nominalMnok: numeric,
            nominalFormatted,
            indexedMnok: numeric,
            indexedFormatted: nominalFormatted,
            completionYear,
            referenceYear: SSB_INDEX_REFERENCE_YEAR,
            factor: 1,
            percentIncrease: 0,
            isAdjusted: false,
        };
    }

    const clampedYear = Math.max(2010, Math.min(SSB_INDEX_REFERENCE_YEAR, completionYear));
    const baseIndex = SSB_ANNUAL_CONSTRUCTION_INDEX[clampedYear] || SSB_INDEX_REFERENCE_VALUE;
    const factor = SSB_INDEX_REFERENCE_VALUE / baseIndex;
    const indexedMnok = Math.round(numeric * factor * 10) / 10;
    const indexedFormatted = formatNorwegianMnok(indexedMnok) || nominalFormatted;
    const percentIncrease = Math.round((factor - 1) * 1000) / 10;

    return {
        nominalMnok: numeric,
        nominalFormatted,
        indexedMnok,
        indexedFormatted,
        completionYear,
        referenceYear: SSB_INDEX_REFERENCE_YEAR,
        factor,
        percentIncrease,
        isAdjusted: Math.abs(indexedMnok - numeric) >= 0.05,
    };
}

/**
 * Format contract value lines for PDF export according to selected ContractValueMode:
 * - 'NOMINAL': Only original nominal value
 * - 'INDEXED': Only SSB index-regulated value (2026)
 * - 'BOTH': Both nominal value and index-regulated value
 */
export function formatContractValueForPdf(
    nominalVal?: number | string | null,
    timeFrame?: string | null,
    mode: ContractValueMode = 'NOMINAL'
): { label: string; primaryLine: string; secondaryLine?: string } | null {
    const summary = getContractValueSummary(nominalVal, timeFrame);
    if (!summary) return null;

    if (mode === 'INDEXED') {
        return {
            label: 'Kontraktsverdi (indeksreg. eks mva)',
            primaryLine: summary.isAdjusted
                ? `${summary.indexedFormatted} (${summary.referenceYear}-verdi)`
                : summary.indexedFormatted,
        };
    }

    if (mode === 'BOTH') {
        const yearSuffix = summary.completionYear ? ` (${summary.completionYear})` : '';
        return {
            label: 'Kontraktsverdi (eks mva)',
            primaryLine: `${summary.nominalFormatted}${yearSuffix}`,
            secondaryLine: summary.isAdjusted
                ? `Indeksreg. ${summary.referenceYear}: ${summary.indexedFormatted}`
                : undefined,
        };
    }

    // Default: 'NOMINAL'
    return {
        label: 'Kontraktsverdi (eks mva)',
        primaryLine: summary.nominalFormatted,
    };
}
