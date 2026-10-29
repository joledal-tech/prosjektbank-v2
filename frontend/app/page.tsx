'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  PlusIcon,
  MapPinIcon,
  CalendarIcon,
  BuildingOfficeIcon,
  MagnifyingGlassIcon,
  CheckBadgeIcon,
  DocumentTextIcon,
  ArrowsUpDownIcon,
} from '@heroicons/react/24/outline';
import FilterBar, { EMPTY_FILTERS, FilterState } from '../components/FilterBar';
import ThemeToggle from '../components/ThemeToggle';
import { API_URL, authFetch, getStaticUrl } from '../lib/api';
import { getContractValueSummary } from '../lib/pdfConfig';
import { getOmfProjectTypeStyle } from '../lib/omfPalette';
import { useAuth } from '../context/AuthContext';

interface ProjectAttachment {
  id: number;
  filename: string;
  file_path: string;
  file_type?: string;
}

interface Project {
  id: number;
  name: string;
  description?: string;
  client?: string;
  performed_by?: string;
  certification?: string;
  type: string;
  location: string;
  time_frame: string;
  image_url: string;
  images?: { url: string }[];
  attachments?: ProjectAttachment[];
  contract_type?: string;
  tags?: string[];
  structured_tags?: { id: number; name: string; category: string }[];
  contract_value_mnok?: number | null;
  area_m2?: number | null;
  area_unit?: string | null;
}

type SortOption =
  | 'name_asc'
  | 'newest'
  | 'oldest'
  | 'value_desc'
  | 'value_asc'
  | 'area_desc'
  | 'area_asc'
  | 'company_asc';

function hasClientAttestOrCert(project: Project): boolean {
  if (!project.attachments || project.attachments.length === 0) return false;
  return project.attachments.some((a) => {
    const low = (a.filename || '').toLowerCase();
    return low.includes('attest') || low.includes('sertifikat');
  });
}

function parseProjectYears(timeFrame?: string): { startYear: number | null; endYear: number | null } {
  if (!timeFrame) return { startYear: null, endYear: null };
  const matches = timeFrame.match(/\b(19\d{2}|20\d{2})\b/g);
  const years = matches ? matches.map((m) => Number(m)) : [];
  const low = timeFrame.toLowerCase();
  const isOngoing = low.includes('d.d') || low.includes('pågår') || low.includes('dags dato');

  if (years.length === 0) {
    if (isOngoing) {
      const nowYear = new Date().getFullYear();
      return { startYear: nowYear, endYear: nowYear };
    }
    return { startYear: null, endYear: null };
  }

  const startYear = Math.min(...years);
  const endYear = isOngoing ? Math.max(...years, new Date().getFullYear()) : Math.max(...years);
  return { startYear, endYear };
}

function splitCompanies(performedBy?: string): string[] {
  if (!performedBy) return [];
  return performedBy
    .split(/\s*\/\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export default function Home() {
  const { isAdmin } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyWithAttest, setOnlyWithAttest] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('name_asc');
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);

  useEffect(() => {
    authFetch(`${API_URL}/projects/?limit=500`)
      .then((res) => res.json())
      .then((data) => {
        setProjects(Array.isArray(data) ? data : []);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Failed to fetch projects', err);
        setLoading(false);
      });
  }, []);

  const uniqueLocations = useMemo(
    () =>
      Array.from(new Set(projects.map((p) => p.location).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, 'nb')
      ),
    [projects]
  );

  const uniqueCompanies = useMemo(() => {
    const all = projects.flatMap((p) => splitCompanies(p.performed_by));
    return Array.from(new Set(all)).sort((a, b) => a.localeCompare(b, 'nb'));
  }, [projects]);

  const uniqueContractTypes = useMemo(
    () =>
      Array.from(
        new Set(projects.map((p) => (p.contract_type || '').trim()).filter(Boolean))
      ).sort((a, b) => a.localeCompare(b, 'nb')),
    [projects]
  );

  const typeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of projects) {
      if (p.type) {
        counts[p.type] = (counts[p.type] || 0) + 1;
      }
    }
    return counts;
  }, [projects]);

  const attestCount = useMemo(
    () => projects.filter((p) => hasClientAttestOrCert(p)).length,
    [projects]
  );

  const filteredAndSortedProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const yearTrimmed = filters.year.trim();
    const numericYear = /^\d{4}$/.test(yearTrimmed) ? Number(yearTrimmed) : null;

    const matching = projects.filter((project) => {
      if (onlyWithAttest && !hasClientAttestOrCert(project)) {
        return false;
      }

      if (q) {
        const haystack = [
          project.name,
          project.location,
          project.type,
          project.client,
          project.performed_by,
          project.contract_type,
          project.certification,
          project.description,
          ...(project.tags || []),
          ...(project.structured_tags?.map((t) => t.name) || []),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        if (!haystack.includes(q)) return false;
      }

      if (filters.type && project.type !== filters.type) {
        return false;
      }

      if (filters.company) {
        const comps = splitCompanies(project.performed_by);
        if (!comps.includes(filters.company)) return false;
      }

      if (filters.location && project.location !== filters.location) {
        return false;
      }

      if (filters.contractType && (project.contract_type || '') !== filters.contractType) {
        return false;
      }

      if (yearTrimmed) {
        const tf = (project.time_frame || '').toLowerCase();
        if (numericYear !== null) {
          const { startYear, endYear } = parseProjectYears(project.time_frame);
          const inInterval =
            startYear !== null && endYear !== null && numericYear >= startYear && numericYear <= endYear;
          if (!inInterval && !tf.includes(yearTrimmed.toLowerCase())) {
            return false;
          }
        } else if (!tf.includes(yearTrimmed.toLowerCase())) {
          return false;
        }
      }

      if (filters.mnok) {
        const value = project.contract_value_mnok;
        if (value === null || value === undefined || value <= 0) return false;
        if (filters.mnok === '0-50' && value >= 50) return false;
        if (filters.mnok === '50-100' && (value < 50 || value >= 100)) return false;
        if (filters.mnok === '100-250' && (value < 100 || value >= 250)) return false;
        if (filters.mnok === '250-500' && (value < 250 || value >= 500)) return false;
        if (filters.mnok === '500+' && value < 500) return false;
      }

      if (filters.area) {
        const area = project.area_m2;
        if (area === null || area === undefined || area <= 0) return false;
        if (filters.area === '0-1000' && area >= 1000) return false;
        if (filters.area === '1000-5000' && (area < 1000 || area >= 5000)) return false;
        if (filters.area === '5000-15000' && (area < 5000 || area >= 15000)) return false;
        if (filters.area === '15000+' && area < 15000) return false;
      }

      if (filters.tag) {
        const hasTag = project.structured_tags?.some((t) => t.name === filters.tag);
        if (!hasTag) return false;
      }

      return true;
    });

    return [...matching].sort((a, b) => {
      const byName = () => a.name.localeCompare(b.name, 'nb');

      if (sortBy === 'name_asc') {
        return byName();
      }

      if (sortBy === 'company_asc') {
        const ca = (a.performed_by || '').trim();
        const cb = (b.performed_by || '').trim();
        if (!ca && cb) return 1;
        if (ca && !cb) return -1;
        const cmp = ca.localeCompare(cb, 'nb');
        return cmp !== 0 ? cmp : byName();
      }

      if (sortBy === 'newest' || sortBy === 'oldest') {
        const ya = parseProjectYears(a.time_frame);
        const yb = parseProjectYears(b.time_frame);
        if (ya.endYear === null && yb.endYear === null) return byName();
        if (ya.endYear === null) return 1;
        if (yb.endYear === null) return -1;

        if (ya.endYear !== yb.endYear) {
          return sortBy === 'newest' ? yb.endYear - ya.endYear : ya.endYear - yb.endYear;
        }
        const sa = ya.startYear ?? ya.endYear;
        const sb = yb.startYear ?? yb.endYear;
        if (sa !== sb) {
          return sortBy === 'newest' ? sb - sa : sa - sb;
        }
        return byName();
      }

      if (sortBy === 'value_desc' || sortBy === 'value_asc') {
        const va = a.contract_value_mnok && a.contract_value_mnok > 0 ? a.contract_value_mnok : null;
        const vb = b.contract_value_mnok && b.contract_value_mnok > 0 ? b.contract_value_mnok : null;
        if (va === null && vb === null) return byName();
        if (va === null) return 1;
        if (vb === null) return -1;
        if (va !== vb) {
          return sortBy === 'value_desc' ? vb - va : va - vb;
        }
        return byName();
      }

      if (sortBy === 'area_desc' || sortBy === 'area_asc') {
        const aa = a.area_m2 && a.area_m2 > 0 ? a.area_m2 : null;
        const ab = b.area_m2 && b.area_m2 > 0 ? b.area_m2 : null;
        if (aa === null && ab === null) return byName();
        if (aa === null) return 1;
        if (ab === null) return -1;
        if (aa !== ab) {
          return sortBy === 'area_desc' ? ab - aa : aa - ab;
        }
        return byName();
      }

      return byName();
    });
  }, [projects, searchQuery, onlyWithAttest, filters, sortBy]);

  if (loading) {
    return (
      <div className="text-center mt-12 text-sm font-medium text-[#475569] dark:text-[#94A3B8]">
        Laster prosjekter...
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-6 pt-1">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold uppercase tracking-[-0.022em] leading-[1.08] text-[#011627] dark:text-[#F8FAFC]">
            Alle Prosjekter
          </h2>
          <p className="text-sm text-[#475569] dark:text-[#A8BDCE] mt-1 tabular-nums">
            Viser{' '}
            <span className="font-semibold text-[#011627] dark:text-white">
              {filteredAndSortedProjects.length}
            </span>{' '}
            av{' '}
            <span className="font-semibold text-[#011627] dark:text-white">{projects.length}</span>{' '}
            referanseprosjekter
            {attestCount > 0 && (
              <>
                {' · '}
                <span className="text-[#28583F] dark:text-[#86EFAC] font-medium">
                  {attestCount} med byggherreattest eller sertifikat
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <ThemeToggle />
          {isAdmin && (
            <Link
              href="/project/new"
              className="bg-[#02547B] hover:bg-[#024566] dark:bg-omf-cyan dark:hover:bg-[#008AC6] text-white px-4 py-2 rounded-[6px] shadow-xs flex items-center gap-2 text-sm font-semibold transition-colors"
            >
              <PlusIcon className="h-4 w-4" />
              Registrer prosjekt
            </Link>
          )}
        </div>
      </div>

      {/* Quick Search + Sort Selector + Attest Toggle Toolbar */}
      <div className="flex flex-col lg:flex-row gap-3 mb-5">
        <div className="relative flex-1">
          <MagnifyingGlassIcon className="h-5 w-5 text-[#64748B] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Søk på prosjektnavn, kommune, byggherre, ØMF-selskap eller beskrivelse..."
            className="w-full pl-10 pr-4 py-2 text-base sm:text-sm bg-white dark:bg-[#0B2238] border border-[#011627]/[0.13] dark:border-white/[0.14] rounded-[6px] text-[#011627] dark:text-[#F8FAFC] placeholder:text-[#64748B] dark:placeholder:text-[#8BA3B8] focus:outline-none focus:border-omf-cyan focus:ring-2 focus:ring-omf-cyan/20 shadow-2xs"
          />
        </div>

        <div className="flex flex-col sm:flex-row gap-3 shrink-0">
          {/* Sort Dropdown */}
          <div className="relative flex items-center">
            <ArrowsUpDownIcon className="h-4 w-4 text-[#64748B] dark:text-[#94A3B8] absolute left-3 pointer-events-none" />
            <select
              aria-label="Sorter prosjekter etter"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="w-full sm:w-auto pl-9 pr-8 py-2 text-base sm:text-sm font-medium bg-white dark:bg-[#0B2238] border border-[#011627]/[0.13] dark:border-white/[0.14] rounded-[6px] text-[#011627] dark:text-[#F8FAFC] focus:outline-none focus:border-omf-cyan focus:ring-2 focus:ring-omf-cyan/20 shadow-2xs cursor-pointer"
            >
              <option value="name_asc">Sorter: Navn (A – Å)</option>
              <option value="newest">Sorter: Nyeste først</option>
              <option value="oldest">Sorter: Eldste først</option>
              <option value="value_desc">Sorter: Kontraktsverdi (høy – lav)</option>
              <option value="value_asc">Sorter: Kontraktsverdi (lav – høy)</option>
              <option value="area_desc">Sorter: Areal m² (størst – minst)</option>
              <option value="area_asc">Sorter: Areal m² (minst – størst)</option>
              <option value="company_asc">Sorter: ØMF-selskap (A – Å)</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setOnlyWithAttest((prev) => !prev)}
            className={`px-3.5 py-2 rounded-[6px] text-sm font-semibold border flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer shadow-2xs ${
              onlyWithAttest
                ? 'bg-[#4D8367] text-white border-[#4D8367]'
                : 'bg-white dark:bg-[#0B2238] text-[#011627] dark:text-[#E2ECF4] border-[#011627]/[0.13] dark:border-white/[0.14] hover:border-[#4D8367] dark:hover:border-[#86EFAC]/60'
            }`}
          >
            <CheckBadgeIcon
              className={`h-4 w-4 ${
                onlyWithAttest ? 'text-white' : 'text-[#4D8367] dark:text-[#86EFAC]'
              }`}
            />
            Kun med attest / sertifikat
            <span
              className={`text-xs px-1.5 py-0.5 rounded-[4px] tabular-nums ${
                onlyWithAttest
                  ? 'bg-black/20 text-white'
                  : 'bg-[#EAE8E0] dark:bg-white/10 text-[#011627] dark:text-[#E2ECF4]'
              }`}
            >
              {attestCount}
            </span>
          </button>
        </div>
      </div>

      <FilterBar
        filters={filters}
        onFilterChange={setFilters}
        uniqueLocations={uniqueLocations}
        uniqueCompanies={uniqueCompanies}
        uniqueContractTypes={uniqueContractTypes}
        typeCounts={typeCounts}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-5">
        {filteredAndSortedProjects.map((project, idx) => {
          const hasAttest = hasClientAttestOrCert(project);
          const fileCount = project.attachments?.length || 0;
          const isDeferred = idx >= 9;
          const catStyle = getOmfProjectTypeStyle(project.type);

          return (
            <div
              key={project.id}
              className={`group/card bg-white dark:bg-[#0B2238] rounded-[10px] overflow-hidden border border-[#011627]/[0.09] dark:border-white/[0.10] shadow-[0_1px_2px_rgba(1,22,39,0.05),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_6px_18px_-6px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)] hover:border-[#02547B]/40 dark:hover:border-omf-cyan/55 transition-colors duration-150 flex flex-col ${
                isDeferred ? 'project-card-deferred' : ''
              }`}
            >
              <Link
                href={`/project/${project.id}`}
                className="block h-48 bg-[#EAE8E0] dark:bg-[#071D30] w-full overflow-hidden relative"
              >
                {project.images && project.images.length > 0 ? (
                  <img
                    src={getStaticUrl(project.images[0].url)}
                    alt={project.name}
                    loading={idx < 6 ? 'eager' : 'lazy'}
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                ) : project.image_url ? (
                  <img
                    src={getStaticUrl(project.image_url)}
                    alt={project.name}
                    loading={idx < 6 ? 'eager' : 'lazy'}
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="h-full w-full flex flex-col items-center justify-center text-[#64748B] dark:text-[#8BA3B8] px-4 text-center">
                    <DocumentTextIcon className="h-8 w-8 mb-1 opacity-60" />
                    <span className="text-xs font-medium uppercase tracking-[0.06em]">
                      {hasAttest ? 'Byggherreattest vedlagt' : 'Ingen prosjektfoto'}
                    </span>
                  </div>
                )}
              </Link>

              {/* Architectural ØMF Category Bar */}
              <div
                className="h-[3px] w-full shrink-0"
                style={{ backgroundColor: catStyle.barHex }}
                aria-hidden="true"
              />

              <div className="p-4 flex-1 flex flex-col">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <span
                    className={`text-[11px] font-bold uppercase tracking-[0.06em] px-2 py-0.5 rounded-[4px] ${catStyle.badgeClass}`}
                  >
                    {project.type}
                  </span>
                  {hasAttest && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#28583F] dark:text-[#86EFAC] bg-[#EAF3EE] dark:bg-[#133627] border border-[#4D8367]/25 dark:border-[#86EFAC]/25 px-2 py-0.5 rounded-[4px]">
                      <CheckBadgeIcon className="h-3.5 w-3.5" />
                      Attest / Sertifikat
                    </span>
                  )}
                </div>

                <Link href={`/project/${project.id}`} className="group">
                  <h3 className="text-[17px] font-bold tracking-[-0.015em] leading-[1.22] mb-2.5 text-[#011627] dark:text-[#F8FAFC] group-hover:text-[#02547B] dark:group-hover:text-omf-cyan transition-colors">
                    {project.name}
                  </h3>
                </Link>

                <div className="space-y-1.5 text-sm text-[#334155] dark:text-[#CBD5E1] mb-4">
                  <div className="flex items-center gap-2">
                    <MapPinIcon className="h-4 w-4 text-[#0A4660] dark:text-[#CED600] shrink-0" />
                    <span className="truncate">{project.location}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CalendarIcon className="h-4 w-4 text-[#0A4660] dark:text-[#CED600] shrink-0" />
                    <span className="truncate tabular-nums">
                      {project.time_frame || 'Tid ikke angitt'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <BuildingOfficeIcon className="h-4 w-4 text-[#0A4660] dark:text-[#CED600] shrink-0" />
                    <span className="truncate">
                      {project.performed_by
                        ? `${project.performed_by} · ${project.contract_type || 'Totalentreprise'}`
                        : project.contract_type || 'Totalentreprise'}
                    </span>
                  </div>
                </div>

                {/* Key Figures Hairline Strip (bottom-aligned via mt-auto) */}
                <div className="mt-auto pt-3 border-t border-[#011627]/[0.08] dark:border-white/[0.09] grid grid-cols-2 divide-x divide-[#011627]/[0.08] dark:divide-white/[0.09] text-xs">
                  <div className="pr-3">
                    <span className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#64748B] dark:text-[#8BA3B8]">
                      Areal
                    </span>
                    <span className="font-bold text-[#011627] dark:text-white tabular-nums">
                      {project.area_m2
                        ? `${project.area_m2.toLocaleString('no-NO')} m²${
                            project.area_unit && project.area_unit !== 'NONE'
                              ? ` ${project.area_unit}`
                              : ''
                          }`
                        : '–'}
                    </span>
                  </div>
                  <div className="pl-3 text-right">
                    <span className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#64748B] dark:text-[#8BA3B8]">
                      Kontrakt
                    </span>
                    {(() => {
                      const contractSummary = getContractValueSummary(
                        project.contract_value_mnok,
                        project.time_frame
                      );
                      if (!contractSummary) {
                        return (
                          <span className="font-bold text-[#011627] dark:text-white tabular-nums">
                            –
                          </span>
                        );
                      }
                      return (
                        <>
                          <span className="block font-bold text-[#011627] dark:text-white tabular-nums">
                            {contractSummary.nominalFormatted}
                          </span>
                          <span
                            className="block text-[10.5px] text-[#526071] dark:text-[#94A3B8] tabular-nums mt-0.5"
                            title={
                              contractSummary.isAdjusted && contractSummary.completionYear
                                ? `SSB Byggekostnadsindeks fra ${contractSummary.completionYear} til ${contractSummary.referenceYear} (+${contractSummary.percentIncrease.toLocaleString('no-NO')} %)`
                                : `Oppført i ${contractSummary.referenceYear}-kroneverdi`
                            }
                          >
                            Indeksreg.: {contractSummary.indexedFormatted}
                          </span>
                        </>
                      );
                    })()}
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-[#011627]/[0.08] dark:border-white/[0.09] flex items-center justify-between">
                  <span className="text-xs text-[#64748B] dark:text-[#8BA3B8] tabular-nums">
                    {fileCount > 0 ? `${fileCount} vedlegg` : ''}
                  </span>
                  <Link
                    href={`/project/${project.id}`}
                    className="text-[#02547B] dark:text-[#38BDF8] hover:text-omf-cyan font-bold uppercase text-xs hover:underline tracking-[0.06em] transition-colors"
                  >
                    Åpne prosjekt
                  </Link>
                </div>
              </div>
            </div>
          );
        })}

        {filteredAndSortedProjects.length === 0 && (
          <div className="col-span-full text-center py-12 px-4 text-[#334155] dark:text-[#CBD5E1] bg-white dark:bg-[#0B2238] rounded-[10px] border border-dashed border-[#011627]/20 dark:border-white/20">
            <p className="font-semibold mb-2">
              Ingen prosjekter treffer gjeldende søk eller filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setOnlyWithAttest(false);
                setFilters(EMPTY_FILTERS);
              }}
              className="mt-1 px-4 py-1.5 bg-[#02547B] dark:bg-omf-cyan text-white text-sm font-semibold rounded-[6px] hover:opacity-90 transition-opacity cursor-pointer"
            >
              Nullstill søk og filter
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
