import { useEffect, useState } from 'react';
import { API_URL, authFetch } from '../lib/api';
import { getOmfProjectTypeStyle, getOmfTagCategoryStyle } from '../lib/omfPalette';
import { FunnelIcon, XMarkIcon } from '@heroicons/react/24/outline';

interface Tag {
    id: number;
    name: string;
    category: string;
}

interface ProjectType {
    id: number;
    name: string;
}

export interface FilterState {
    type: string | null;
    tagCategory: string | null;
    tag: string | null;
    year: string;
    location: string;
    company: string;
    contractType: string;
    mnok: string;
    area: string;
}

export const EMPTY_FILTERS: FilterState = {
    type: null,
    tagCategory: null,
    tag: null,
    year: '',
    location: '',
    company: '',
    contractType: '',
    mnok: '',
    area: '',
};

interface FilterBarProps {
    filters: FilterState;
    onFilterChange: (newFilters: FilterState) => void;
    uniqueLocations: string[];
    uniqueCompanies?: string[];
    uniqueContractTypes?: string[];
    typeCounts?: Record<string, number>;
}

export default function FilterBar({
    filters,
    onFilterChange,
    uniqueLocations,
    uniqueCompanies = [],
    uniqueContractTypes = [],
    typeCounts = {},
}: FilterBarProps) {
    const [structuredTags, setStructuredTags] = useState<Tag[]>([]);
    const [categories, setCategories] = useState<string[]>([]);
    const [projectTypes, setProjectTypes] = useState<ProjectType[]>([]);
    const [showFilters, setShowFilters] = useState(false);

    useEffect(() => {
        authFetch(`${API_URL}/structured-tags/`)
            .then((res) => res.json())
            .then((data: Tag[]) => {
                if (!Array.isArray(data)) return;
                setStructuredTags(data);
                const cats = Array.from(new Set(data.map((t) => t.category))).sort((a, b) =>
                    a.localeCompare(b, 'nb')
                );
                setCategories(cats);
            })
            .catch((err) => console.error('Failed to fetch tags', err));

        authFetch(`${API_URL}/types/`)
            .then((res) => res.json())
            .then((data: ProjectType[]) => {
                if (!Array.isArray(data)) return;
                const validTypes = data
                    .filter((t) => t.name && t.name.length < 35)
                    .sort((a, b) => a.name.localeCompare(b.name, 'nb'));
                setProjectTypes(validTypes);
            })
            .catch((err) => console.error('Failed to fetch types', err));
    }, []);

    const updateFilter = (key: keyof FilterState, value: string | null) => {
        const newFilters = { ...filters, [key]: value ?? '' } as FilterState;
        if (key === 'type' || key === 'tagCategory' || key === 'tag') {
            (newFilters as any)[key] = value;
        }
        if (key === 'tagCategory') {
            newFilters.tag = null;
        }
        onFilterChange(newFilters);
    };

    const visibleTags = filters.tagCategory
        ? structuredTags.filter((t) => t.category === filters.tagCategory)
        : [];

    const activeAdvancedCount = [
        filters.company,
        filters.location,
        filters.contractType,
        filters.year,
        filters.mnok,
        filters.area,
        filters.tag,
    ].filter(Boolean).length;

    const hasAnyActiveFilter = Boolean(filters.type || activeAdvancedCount > 0);

    return (
        <div className="mb-0 space-y-4">
            {/* 1. Primary Filters: Canonical Project Types (Tabs) */}
            <div className="flex items-center justify-between border-b border-[#011627]/[0.12] dark:border-white/[0.12] pb-1 relative">
                <div className="flex overflow-x-auto gap-1.5 no-scrollbar mask-gradient-right flex-1 pr-10 mr-3 items-center">
                    <button
                        type="button"
                        onClick={() => updateFilter('type', null)}
                        className={`px-3.5 py-2 text-xs font-bold uppercase tracking-[0.04em] transition-colors border-b-2 -mb-[5px] whitespace-nowrap shrink-0 cursor-pointer ${
                            !filters.type
                                ? 'border-[#02547B] text-[#02547B] dark:border-omf-cyan dark:text-omf-cyan'
                                : 'border-transparent text-[#475569] hover:text-[#011627] dark:text-[#94A3B8] dark:hover:text-white'
                        }`}
                    >
                        Alle typer
                    </button>
                    {projectTypes.map((t) => {
                        const count = typeCounts[t.name];
                        const isActive = filters.type === t.name;
                        const typeStyle = getOmfProjectTypeStyle(t.name);
                        return (
                            <button
                                key={t.id}
                                type="button"
                                onClick={() => updateFilter('type', isActive ? null : t.name)}
                                className={`px-3 py-2 text-xs font-bold uppercase tracking-[0.04em] transition-colors border-b-2 -mb-[5px] whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
                                    isActive
                                        ? typeStyle.activeTabClass
                                        : 'border-transparent text-[#475569] hover:text-[#011627] dark:text-[#94A3B8] dark:hover:text-white'
                                }`}
                            >
                                <span
                                    className="w-1.5 h-1.5 rounded-full shrink-0"
                                    style={{ backgroundColor: typeStyle.barHex }}
                                    aria-hidden="true"
                                />
                                <span>{t.name}</span>
                                {typeof count === 'number' && count > 0 && (
                                    <span
                                        className={`text-[10px] font-semibold px-1.5 py-0.2 rounded-[4px] tabular-nums ${
                                            isActive
                                                ? typeStyle.countBadgeActiveClass
                                                : 'bg-[#EAE8E0] dark:bg-[#0B2238] text-[#475569] dark:text-[#94A3B8]'
                                        }`}
                                    >
                                        {count}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>

                {/* Toggle Advanced Filters */}
                <button
                    type="button"
                    onClick={() => setShowFilters(!showFilters)}
                    className={`flex items-center gap-2 px-3.5 py-1.5 rounded-[6px] text-xs font-bold uppercase tracking-[0.06em] transition-colors shrink-0 cursor-pointer ${
                        showFilters || activeAdvancedCount > 0
                            ? 'bg-[#02547B] dark:bg-omf-cyan text-white shadow-xs'
                            : 'bg-white text-[#011627] hover:bg-[#EAE8E0] dark:bg-[#0B2238] dark:text-[#E2ECF4] dark:hover:bg-[#12314E] border border-[#011627]/[0.13] dark:border-white/[0.14]'
                    }`}
                >
                    <FunnelIcon className="h-4 w-4" />
                    <span>Filter</span>
                    {activeAdvancedCount > 0 && (
                        <span className="bg-white text-[#02547B] text-[11px] px-1.5 rounded-full font-bold tabular-nums">
                            {activeAdvancedCount}
                        </span>
                    )}
                </button>
            </div>

            {/* 2. Collapsible Advanced Filters Section */}
            {showFilters && (
                <div className="bg-white dark:bg-[#0B2238] rounded-[10px] border border-[#011627]/[0.10] dark:border-white/[0.12] shadow-xs">
                    {/* Structured 6-field Drill-down Grid */}
                    <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 border-b border-[#011627]/[0.08] dark:border-white/[0.09]">
                        {/* ØMF Company */}
                        <div>
                            <label className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-[0.06em] mb-1">
                                Utførende ØMF-selskap
                            </label>
                            <select
                                value={filters.company}
                                onChange={(e) => updateFilter('company', e.target.value)}
                                className="w-full text-base sm:text-sm bg-[#FAF9F6] dark:bg-[#071D30] border border-[#011627]/[0.14] dark:border-white/[0.14] rounded-[6px] px-2.5 py-1.5 text-[#011627] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-omf-cyan/20 focus:border-omf-cyan"
                            >
                                <option value="">Alle ØMF-selskaper</option>
                                {uniqueCompanies.map((comp) => (
                                    <option key={comp} value={comp}>
                                        {comp}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Location Dropdown */}
                        <div>
                            <label className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-[0.06em] mb-1">
                                Sted / Kommune
                            </label>
                            <select
                                value={filters.location}
                                onChange={(e) => updateFilter('location', e.target.value)}
                                className="w-full text-base sm:text-sm bg-[#FAF9F6] dark:bg-[#071D30] border border-[#011627]/[0.14] dark:border-white/[0.14] rounded-[6px] px-2.5 py-1.5 text-[#011627] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-omf-cyan/20 focus:border-omf-cyan"
                            >
                                <option value="">Alle steder</option>
                                {uniqueLocations.map((loc) => (
                                    <option key={loc} value={loc}>
                                        {loc}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Contract Type Dropdown */}
                        <div>
                            <label className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-[0.06em] mb-1">
                                Entrepriseform
                            </label>
                            <select
                                value={filters.contractType}
                                onChange={(e) => updateFilter('contractType', e.target.value)}
                                className="w-full text-base sm:text-sm bg-[#FAF9F6] dark:bg-[#071D30] border border-[#011627]/[0.14] dark:border-white/[0.14] rounded-[6px] px-2.5 py-1.5 text-[#011627] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-omf-cyan/20 focus:border-omf-cyan"
                            >
                                <option value="">Alle entrepriseformer</option>
                                {uniqueContractTypes.map((ct) => (
                                    <option key={ct} value={ct}>
                                        {ct}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Year Search */}
                        <div>
                            <label className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-[0.06em] mb-1">
                                Byggeår (aktivt i år)
                            </label>
                            <input
                                type="text"
                                inputMode="numeric"
                                placeholder="f.eks. 2023"
                                value={filters.year}
                                onChange={(e) => updateFilter('year', e.target.value)}
                                className="w-full text-base sm:text-sm bg-[#FAF9F6] dark:bg-[#071D30] border border-[#011627]/[0.14] dark:border-white/[0.14] rounded-[6px] px-2.5 py-1.5 text-[#011627] dark:text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-omf-cyan/20 focus:border-omf-cyan tabular-nums"
                            />
                        </div>

                        {/* Contract Value Range */}
                        <div>
                            <label className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-[0.06em] mb-1">
                                Kontraktsverdi (MNOK eks. mva.)
                            </label>
                            <select
                                value={filters.mnok}
                                onChange={(e) => updateFilter('mnok', e.target.value)}
                                className="w-full text-base sm:text-sm bg-[#FAF9F6] dark:bg-[#071D30] border border-[#011627]/[0.14] dark:border-white/[0.14] rounded-[6px] px-2.5 py-1.5 text-[#011627] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-omf-cyan/20 focus:border-omf-cyan"
                            >
                                <option value="">Alle verdier</option>
                                <option value="0-50">Under 50 MNOK</option>
                                <option value="50-100">50 – 100 MNOK</option>
                                <option value="100-250">100 – 250 MNOK</option>
                                <option value="250-500">250 – 500 MNOK</option>
                                <option value="500+">Over 500 MNOK</option>
                            </select>
                        </div>

                        {/* Area Range */}
                        <div>
                            <label className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-[0.06em] mb-1">
                                Areal (m²)
                            </label>
                            <select
                                value={filters.area}
                                onChange={(e) => updateFilter('area', e.target.value)}
                                className="w-full text-base sm:text-sm bg-[#FAF9F6] dark:bg-[#071D30] border border-[#011627]/[0.14] dark:border-white/[0.14] rounded-[6px] px-2.5 py-1.5 text-[#011627] dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-omf-cyan/20 focus:border-omf-cyan"
                            >
                                <option value="">Alle størrelser</option>
                                <option value="0-1000">Under 1 000 m²</option>
                                <option value="1000-5000">1 000 – 5 000 m²</option>
                                <option value="5000-15000">5 000 – 15 000 m²</option>
                                <option value="15000+">Over 15 000 m²</option>
                            </select>
                        </div>
                    </div>

                    {/* Structured Tags Section (Categories A–H) */}
                    <div className="p-4">
                        <label className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-[0.06em] mb-2">
                            Fagkriterier og gjennomføring (A–H)
                        </label>
                        <div className="flex flex-wrap gap-2 mb-3">
                            <button
                                type="button"
                                onClick={() => updateFilter('tagCategory', null)}
                                className={`px-3 py-1 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                                    !filters.tagCategory
                                        ? 'bg-[#011627] text-white border-[#011627] dark:bg-omf-cyan dark:border-omf-cyan'
                                        : 'bg-[#FAF9F6] text-[#334155] border-[#011627]/[0.14] hover:border-[#011627]/40 dark:bg-[#071D30] dark:border-white/[0.14] dark:text-[#CBD5E1]'
                                }`}
                            >
                                Alle kategorier
                            </button>
                            {categories.map((cat) => {
                                const catStyle = getOmfTagCategoryStyle(cat);
                                const active = filters.tagCategory === cat;
                                return (
                                    <button
                                        key={cat}
                                        type="button"
                                        onClick={() =>
                                            updateFilter('tagCategory', active ? null : cat)
                                        }
                                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                                            active
                                                ? catStyle.badgeClass
                                                : 'bg-[#FAF9F6] text-[#334155] border-[#011627]/[0.14] hover:border-[#02547B] dark:bg-[#071D30] dark:border-white/[0.14] dark:text-[#CBD5E1]'
                                        }`}
                                    >
                                        <span
                                            className="w-1.5 h-1.5 rounded-full shrink-0"
                                            style={{ backgroundColor: catStyle.barHex }}
                                            aria-hidden="true"
                                        />
                                        {cat}
                                    </button>
                                );
                            })}
                        </div>

                        {filters.tagCategory && (
                            <div className="flex flex-wrap gap-2 bg-[#FAF9F6] dark:bg-[#071D30] p-3 rounded-[6px] border border-[#011627]/[0.09] dark:border-white/[0.10]">
                                {visibleTags.map((tag) => (
                                    <button
                                        key={tag.id}
                                        type="button"
                                        onClick={() => updateFilter('tag', filters.tag === tag.name ? null : tag.name)}
                                        className={`px-3 py-1 rounded-[4px] text-xs font-semibold transition-colors border cursor-pointer ${
                                            filters.tag === tag.name
                                                ? 'bg-[#02547B] dark:bg-omf-cyan text-white border-[#02547B] dark:border-omf-cyan shadow-xs'
                                                : 'bg-white text-[#011627] border-[#011627]/[0.12] hover:border-[#02547B] dark:bg-[#0B2238] dark:text-[#E2ECF4] dark:border-white/[0.12]'
                                        }`}
                                    >
                                        {tag.name}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Active Filter Summary / Reset */}
            {hasAnyActiveFilter && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-[#475569] dark:text-[#94A3B8] font-semibold uppercase tracking-[0.06em]">
                        Aktive valg:
                    </span>
                    {filters.type && (
                        <button
                            type="button"
                            onClick={() => updateFilter('type', null)}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] font-semibold cursor-pointer ${getOmfProjectTypeStyle(filters.type).badgeClass}`}
                        >
                            Type: {filters.type}
                            <XMarkIcon className="h-3.5 w-3.5" />
                        </button>
                    )}
                    {filters.company && (
                        <button
                            type="button"
                            onClick={() => updateFilter('company', '')}
                            className="inline-flex items-center gap-1 bg-[#E7F0F3] dark:bg-[#0F3344] text-[#0A4660] dark:text-[#7CD4F0] border border-[#0A4660]/20 dark:border-[#7CD4F0]/25 px-2 py-0.5 rounded-[4px] font-medium cursor-pointer"
                        >
                            Selskap: {filters.company}
                            <XMarkIcon className="h-3.5 w-3.5" />
                        </button>
                    )}
                    {filters.location && (
                        <button
                            type="button"
                            onClick={() => updateFilter('location', '')}
                            className="inline-flex items-center gap-1 bg-[#E7F0F3] dark:bg-[#0F3344] text-[#0A4660] dark:text-[#7CD4F0] border border-[#0A4660]/20 dark:border-[#7CD4F0]/25 px-2 py-0.5 rounded-[4px] font-medium cursor-pointer"
                        >
                            Sted: {filters.location}
                            <XMarkIcon className="h-3.5 w-3.5" />
                        </button>
                    )}
                    {filters.contractType && (
                        <button
                            type="button"
                            onClick={() => updateFilter('contractType', '')}
                            className="inline-flex items-center gap-1 bg-[#E7F0F3] dark:bg-[#0F3344] text-[#0A4660] dark:text-[#7CD4F0] border border-[#0A4660]/20 dark:border-[#7CD4F0]/25 px-2 py-0.5 rounded-[4px] font-medium cursor-pointer"
                        >
                            Entreprise: {filters.contractType}
                            <XMarkIcon className="h-3.5 w-3.5" />
                        </button>
                    )}
                    {filters.year && (
                        <button
                            type="button"
                            onClick={() => updateFilter('year', '')}
                            className="inline-flex items-center gap-1 bg-[#E7F0F3] dark:bg-[#0F3344] text-[#0A4660] dark:text-[#7CD4F0] border border-[#0A4660]/20 dark:border-[#7CD4F0]/25 px-2 py-0.5 rounded-[4px] font-medium tabular-nums cursor-pointer"
                        >
                            År: {filters.year}
                            <XMarkIcon className="h-3.5 w-3.5" />
                        </button>
                    )}
                    {filters.mnok && (
                        <button
                            type="button"
                            onClick={() => updateFilter('mnok', '')}
                            className="inline-flex items-center gap-1 bg-[#E7F0F3] dark:bg-[#0F3344] text-[#0A4660] dark:text-[#7CD4F0] border border-[#0A4660]/20 dark:border-[#7CD4F0]/25 px-2 py-0.5 rounded-[4px] font-medium tabular-nums cursor-pointer"
                        >
                            Verdi: {filters.mnok} MNOK
                            <XMarkIcon className="h-3.5 w-3.5" />
                        </button>
                    )}
                    {filters.area && (
                        <button
                            type="button"
                            onClick={() => updateFilter('area', '')}
                            className="inline-flex items-center gap-1 bg-[#E7F0F3] dark:bg-[#0F3344] text-[#0A4660] dark:text-[#7CD4F0] border border-[#0A4660]/20 dark:border-[#7CD4F0]/25 px-2 py-0.5 rounded-[4px] font-medium tabular-nums cursor-pointer"
                        >
                            Areal: {filters.area} m²
                            <XMarkIcon className="h-3.5 w-3.5" />
                        </button>
                    )}
                    {filters.tag && (
                        <button
                            type="button"
                            onClick={() => updateFilter('tag', null)}
                            className="inline-flex items-center gap-1 bg-[#E7F0F3] dark:bg-[#0F3344] text-[#0A4660] dark:text-[#7CD4F0] border border-[#0A4660]/20 dark:border-[#7CD4F0]/25 px-2 py-0.5 rounded-[4px] font-medium cursor-pointer"
                        >
                            Kriterium: {filters.tag}
                            <XMarkIcon className="h-3.5 w-3.5" />
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={() => onFilterChange(EMPTY_FILTERS)}
                        className="text-[#821D1C] dark:text-[#FCA5A5] hover:underline ml-1 font-bold uppercase tracking-[0.06em] cursor-pointer"
                    >
                        Nullstill alle
                    </button>
                </div>
            )}
        </div>
    );
}
