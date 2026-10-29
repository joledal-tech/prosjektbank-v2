'use client';
import { API_URL, authFetch, getStaticUrl } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

import { useEffect, useState, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {
    PencilSquareIcon,
    EyeIcon,
    ArrowDownTrayIcon,
    DocumentTextIcon,
    CheckBadgeIcon,
} from '@heroicons/react/24/outline';
import { ProjectPDF } from '../../../components/ProjectPDF';
import { PDFPreviewModal } from '../../../components/PDFPreviewModal';
import {
    AreaUnitType,
    CLASSIC_OMF_LAYOUTS,
    ContractValueMode,
    DEFAULT_PDF_LAYOUT,
    ENABLE_MODERN_PDF_BY_DEFAULT,
    getContractValueSummary,
    MODERN_OMF_LAYOUTS,
    ProjectPdfLayoutId,
} from '@/lib/pdfConfig';
import { getOmfProjectTypeStyle, getOmfTagCategoryStyle } from '@/lib/omfPalette';

// Removed PDFDownloadLink dynamic import in favor of manual handling

export default function ProjectDetailPage() {
    const { isAdmin } = useAuth();
    const params = useParams();
    const router = useRouter();
    const [project, setProject] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [activeImageIndex, setActiveImageIndex] = useState(0);
    const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
    const [showPreview, setShowPreview] = useState(false);

    // Team Member State
    const [showAddTeamModal, setShowAddTeamModal] = useState(false);
    const [isAddingMember, setIsAddingMember] = useState(false);
    const [newTeamMember, setNewTeamMember] = useState({
        role: '',
        name: '',
        email: '',
        phone: '',
        title: '',
        company: ''
    });

    const submitTeamMember = async () => {
        setIsAddingMember(true);
        try {
            const res = await authFetch(`${API_URL}/projects/${project.id}/team`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    role: newTeamMember.role,
                    new_employee: {
                        name: newTeamMember.name,
                        email: newTeamMember.email,
                        phone: newTeamMember.phone,
                        title: newTeamMember.title,
                        company: newTeamMember.company
                    }
                })
            });

            if (res.ok) {
                const addedMember = await res.json();
                // Update local state
                setProject((prev: any) => ({
                    ...prev,
                    team_members: [...(prev.team_members || []), addedMember]
                }));
                setShowAddTeamModal(false);
                setNewTeamMember({ role: '', name: '', email: '', phone: '', title: '', company: '' });
            } else {
                alert('Kunne ikke legge til person.');
            }
        } catch (err) {
            console.error(err);
            alert('En feil oppstod.');
        } finally {
            setIsAddingMember(false);
        }
    };

    // PDF Options
    const [pdfOptions, setPdfOptions] = useState({
        showEconomy: true,
        showContact: true,
        showDescription: true,
        showRole: true,
        showRelevance: true,
        showChallenges: false,
        areaUnit: 'BRA' as AreaUnitType,
        contractValueMode: 'NOMINAL' as ContractValueMode,
    });

    const resolveImageUrl = (url: string) => {
        if (!url) return '';
        // If it starts with http, return as is
        if (url.startsWith('http')) return url;
        // If it starts with /static, return as is (proxied by Next.js)
        // BUT for react-pdf to work reliably, we might need full URL including origin.
        // Let's try relative first, as Next.js handles it. 
        // Actually, react-pdf needs absolute URLs usually. 
        // Let's us window.location.origin if available, or just relative.
        if (typeof window !== 'undefined') {
            return `${window.location.origin}${url}`;
        }
        return url;
    };

    useEffect(() => {
        if (params.id) {
            authFetch(`${API_URL}/projects/${params.id}`)
                .then(res => (res.ok ? res.json() : null))
                .then(data => {
                    setProject(data);
                    if (data?.area_unit) {
                        setPdfOptions(prev => ({ ...prev, areaUnit: data.area_unit as AreaUnitType }));
                    }
                    setLoading(false);
                })
                .catch(err => {
                    console.error(err);
                    setLoading(false);
                });
        }
    }, [params.id]);

    const [pdfImages, setPdfImages] = useState<{ main: string | null; gallery: string[] }>({ main: null, gallery: [] });

    // Helper to fetch image and convert to base64
    const fetchImageAsBase64 = async (url: string) => {
        try {
            const resolvedUrl = resolveImageUrl(url);
            const response = await fetch(resolvedUrl);
            if (!response.ok) {
                console.error('Failed to fetch image:', response.status, response.statusText);
                return null;
            }
            const blob = await response.blob();
            return new Promise<string>((resolve) => {
                const reader = new FileReader();
                reader.onloadend = () => {
                    const result = reader.result as string;
                    resolve(result);
                };
                reader.readAsDataURL(blob);
            });
        } catch (error) {
            console.error('Error fetching image for PDF:', error);
            return null;
        }
    };

    // Fetch images for PDF when project loads
    useEffect(() => {
        if (project) {
            const loadImages = async () => {
                // Logic matches the web view: prioritize image_url, fallback to images[0]
                const mainUrl = project.image_url || (project.images && project.images.length > 0 ? project.images[0].url : null);
                const galleryUrls = project.images?.map((img: any) => img.url) || [];

                // Fetch the main image (which might be the same as the first gallery image)
                const mainBase64 = mainUrl ? await fetchImageAsBase64(mainUrl) : null;
                const galleryBase64 = await Promise.all(galleryUrls.map((url: string) => fetchImageAsBase64(url)));

                setPdfImages({
                    main: mainBase64,
                    gallery: galleryBase64.filter((img): img is string => img !== null)
                });
            };
            loadImages();
        }
    }, [project]);

    const [pdfLayout, setPdfLayout] = useState<ProjectPdfLayoutId>(DEFAULT_PDF_LAYOUT);
    const [selectedImageIndices, setSelectedImageIndices] = useState<Set<number>>(new Set());

    // Memoize the PDF project data to avoid constant regeneration
    const pdfProject = useMemo(() => {
        if (!project) return null;
        return {
            ...project,
            image_url: pdfImages.main || resolveImageUrl(project.image_url), // Fallback to URL if base64 not ready (though likely won't work if base64 needed)
            images: project.images?.map((img: any, index: number) => ({
                ...img,
                url: pdfImages.gallery[index] || resolveImageUrl(img.url)
            })) || []
        };
    }, [project, pdfImages]);

    const sortedAttachments = useMemo(() => {
        if (!project?.attachments) return [];
        const rank = (fn: string) => {
            const low = (fn || '').toLowerCase();
            if (low.includes('attest')) return 0;
            if (low.includes('sertifikat')) return 1;
            if (low.endsWith('.pdf')) return 2;
            return 3;
        };
        return [...project.attachments].sort((a: any, b: any) => rank(a.filename) - rank(b.filename));
    }, [project?.attachments]);

    if (loading) return <div>Laster...</div>;
    if (!project) return <div>Ikke funnet.</div>;

    const pdfFileName = project
        ? `${project.name.replace(/\s+/g, ' ').trim().replace(/\s+/g, '_')}_referanse.pdf`
        : 'prosjekt.pdf';

    // Helper to get selected images for PDF
    const getSelectedImagesForPdf = () => {
        if (!pdfProject) return [];
        let selectedImgs: string[] = [];
        if (selectedImageIndices.size > 0 && pdfProject.images) {
            selectedImgs = Array.from(selectedImageIndices)
                .sort((a, b) => a - b)
                .map(idx => pdfProject.images[idx]?.url)
                .filter(Boolean);
        }
        return selectedImgs;
    };

    const handleDownloadPdf = async () => {
        if (!pdfProject) return;
        setIsGeneratingPdf(true);
        try {
            const { pdf } = await import('@react-pdf/renderer');
            const selectedImagesForPdf = getSelectedImagesForPdf();

            const blob = await pdf(
                <ProjectPDF
                    project={pdfProject}
                    options={pdfOptions}
                    layout={pdfLayout as any}
                    selectedImages={selectedImagesForPdf}
                />
            ).toBlob();

            // Ensure filename is valid and has .pdf extension
            const finalName = (pdfFileName && pdfFileName.endsWith('.pdf')) ? pdfFileName : 'prosjekt_referanse.pdf';
            console.log('Saving PDF as:', finalName);

            // Use file-saver to force download with correct name
            const { saveAs } = await import('file-saver');
            saveAs(blob, finalName);
        } catch (error) {
            console.error('PDF Generation failed:', error);
            alert('Kunne ikke generere PDF. Prøv igjen.');
        } finally {
            setIsGeneratingPdf(false);
        }
    };

    const typePalette = getOmfProjectTypeStyle(project.type);

    return (
        <div className="bg-white dark:bg-[#0B2238] rounded-[12px] shadow-xs overflow-hidden max-w-6xl mx-auto border border-[#011627]/[0.09] dark:border-white/[0.10]">
            <div
                className="h-1 w-full"
                style={{ backgroundColor: typePalette.barHex }}
                aria-hidden="true"
            />
            <div className="p-6 sm:p-8">
            {/* Top Actions */}
            <div className="flex justify-between items-center mb-6">
                <button
                    onClick={() => router.back()}
                    className="text-sm font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#011627] dark:hover:text-white hover:underline cursor-pointer"
                >
                    &larr; Tilbake til oversikt
                </button>
                {isAdmin && (
                    <div className="flex gap-4">
                        <Link
                            href={`/project/${project.id}/edit`}
                            className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-[#12314E] border border-[#011627]/[0.14] dark:border-white/[0.14] rounded-[6px] text-[#011627] dark:text-white hover:bg-[#FAF9F6] dark:hover:bg-[#173B5E] shadow-2xs text-sm font-medium transition-colors"
                        >
                            <PencilSquareIcon className="h-4 w-4" />
                            Rediger
                        </Link>
                    </div>
                )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Main Content */}
                <div className="lg:col-span-2 space-y-6">
                    <h1 className="text-3xl sm:text-4xl font-bold uppercase tracking-[-0.022em] leading-[1.08] text-[#011627] dark:text-white">
                        {project.name?.replace(/\s+/g, ' ').trim()}
                    </h1>
                    <span
                        className={`inline-block px-3 py-1 rounded-[4px] text-xs font-bold tracking-[0.06em] uppercase ${typePalette.badgeClass}`}
                    >
                        {project.type}
                    </span>

                    {/* Structured Tags Display */}
                    {project.structured_tags && project.structured_tags.length > 0 && (
                        <div className="space-y-4 mt-4 mb-6 border-t border-[#011627]/[0.08] dark:border-white/[0.10] pt-4">
                            {Object.entries(
                                project.structured_tags.reduce((acc: any, tag: any) => {
                                    if (!acc[tag.category]) acc[tag.category] = [];
                                    acc[tag.category].push(tag);
                                    return acc;
                                }, {})
                            ).sort().map(([category, tags]: [string, any]) => {
                                const catStyle = getOmfTagCategoryStyle(category);
                                return (
                                    <div key={category}>
                                        <h5 className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-[0.06em] mb-2 flex items-center gap-1.5">
                                            <span
                                                className="w-1.5 h-1.5 rounded-full shrink-0"
                                                style={{ backgroundColor: catStyle.barHex }}
                                                aria-hidden="true"
                                            />
                                            {category}
                                        </h5>
                                        <div className="flex flex-wrap gap-2">
                                            {tags.map((tag: any) => (
                                                <span
                                                    key={tag.id}
                                                    className={`px-2.5 py-1 text-xs rounded-[4px] font-medium ${catStyle.badgeClass}`}
                                                >
                                                    {tag.name}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {/* Tags Display */}
                    {project.tags && project.tags.length > 0 ? (
                        <div className="flex flex-wrap gap-2 mt-2">
                            {project.tags.map((tag: string, i: number) => (
                                <span key={i} className="px-2 py-1 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 text-xs rounded border border-gray-200 dark:border-gray-600">
                                    {tag}
                                </span>
                            ))}
                        </div>
                    ) : isAdmin ? (
                        <div className="mt-2 text-sm text-gray-400 italic">
                            Ingen emneknagger. <Link href={`/project/${project.id}/edit`} className="underline hover:text-omf-cyan">Legg til</Link>
                        </div>
                    ) : null}

                    {/* Image - Natural Aspect Ratio */}
                    <div className="bg-gray-100 rounded overflow-hidden relative group min-h-[200px]">
                        {(project.images && project.images.length > 0) ? (
                            <img
                                src={resolveImageUrl(project.images[activeImageIndex]?.url || project.images[0].url)}
                                alt={project.name}
                                className="w-full h-auto object-contain max-h-[800px]"
                            />
                        ) : project.image_url ? (
                            <img src={project.image_url} alt={project.name} className="w-full h-auto object-contain max-h-[800px]" />
                        ) : (
                            <div className="w-full h-64 flex items-center justify-center text-gray-400">Ingen bilde</div>
                        )}

                        {/* Interactive Gallery Preview */}
                        {(project.images && project.images.length > 1) && (
                            <div className="absolute bottom-4 right-4 flex gap-2">
                                {project.images.map((img: any, idx: number) => {
                                    if (idx > 4) return null; // Limit to 5 thumbs
                                    return (
                                        <button
                                            key={idx}
                                            onClick={(e) => { e.stopPropagation(); setActiveImageIndex(idx); }}
                                            className={`w-16 h-10 border-2 rounded overflow-hidden shadow transition-transform hover:scale-105 ${activeImageIndex === idx ? 'border-omf-cyan' : 'border-white'}`}
                                        >
                                            <img
                                                src={resolveImageUrl(img.url)}
                                                className="w-full h-full object-cover"
                                            />
                                        </button>
                                    );
                                })}
                                {project.images.length > 5 && (
                                    <div className="w-16 h-10 bg-black bg-opacity-50 text-white flex items-center justify-center text-xs font-bold border-2 border-white rounded">
                                        +{project.images.length - 5}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    <div className="prose max-w-none text-gray-700 dark:text-gray-300">
                        <h3 className="text-xl font-bold uppercase text-omf-dark dark:text-gray-100 border-b border-omf-lime pb-2 mb-4">Beskrivelse</h3>
                        <p className="whitespace-pre-wrap">{project.description || 'Ingen beskrivelse registrert.'}</p>
                    </div>

                    {project.role_description && (
                        <div className="prose max-w-none text-gray-700 dark:text-gray-300 mt-8">
                            <h3 className="text-xl font-bold uppercase text-omf-dark dark:text-gray-100 border-b border-omf-lime pb-2 mb-4">Firmaets rolle i prosjektet</h3>
                            <p className="whitespace-pre-wrap">{project.role_description}</p>
                        </div>
                    )}

                    {project.relevance && (
                        <div className="prose max-w-none text-gray-700 dark:text-gray-300 mt-8">
                            <h3 className="text-xl font-bold uppercase text-omf-dark dark:text-gray-100 border-b border-omf-lime pb-2 mb-4">Relevans</h3>
                            <p className="whitespace-pre-wrap">{project.relevance}</p>
                        </div>
                    )}

                    {project.challenges && (
                        <div className="prose max-w-none text-gray-700 dark:text-gray-300 mt-8">
                            <h3 className="text-xl font-bold uppercase text-omf-dark dark:text-gray-100 border-b border-omf-lime pb-2 mb-4">Utfordringer</h3>
                            <p className="whitespace-pre-wrap">{project.challenges}</p>
                        </div>
                    )}

                    {/* Original Reference Files, Attester & BREEAM Certificates */}
                    {sortedAttachments.length > 0 && (
                        <div className="mt-8">
                            <div className="flex justify-between items-center border-b border-omf-lime pb-2 mb-4">
                                <h3 className="text-xl font-bold uppercase text-omf-dark dark:text-gray-100">
                                    Originalfiler, attester og sertifikater
                                </h3>
                                <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 tabular-nums">
                                    {sortedAttachments.length} {sortedAttachments.length === 1 ? 'dokument' : 'dokumenter'}
                                </span>
                            </div>

                            <div className="divide-y divide-gray-100 dark:divide-gray-700 border border-gray-200/80 dark:border-gray-700 rounded-md bg-gray-50/60 dark:bg-gray-800/60">
                                {sortedAttachments.map((att: any) => {
                                    const fn = att.filename || 'Dokument';
                                    const low = fn.toLowerCase();
                                    const isAttest = low.includes('attest');
                                    const isCert = low.includes('sertifikat');
                                    const isPdf = att.file_type === 'pdf' || low.endsWith('.pdf');
                                    const fileUrl = getStaticUrl(att.file_path);

                                    let categoryLabel = isPdf ? 'Referanseark (PDF)' : 'Grunnlag (Word)';
                                    let badgeClass = 'bg-blue-50 text-omf-cyan border-blue-200/70 dark:bg-omf-cyan/15 dark:border-omf-cyan/30';
                                    if (isAttest) {
                                        categoryLabel = 'Byggherreattest';
                                        badgeClass = 'bg-emerald-50 text-omf-green dark:text-emerald-300 border-emerald-200/80 dark:bg-emerald-950/50 dark:border-emerald-800/60';
                                    } else if (isCert) {
                                        categoryLabel = 'Miljø- / BREEAM-sertifikat';
                                        badgeClass = 'bg-amber-50 text-amber-800 dark:text-amber-200 border-amber-200/80 dark:bg-amber-950/40 dark:border-amber-800/60';
                                    }

                                    return (
                                        <div
                                            key={att.id}
                                            className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white dark:hover:bg-gray-700/60 transition-colors"
                                        >
                                            <div className="flex items-start gap-3 min-w-0">
                                                {isAttest || isCert ? (
                                                    <CheckBadgeIcon className="h-5 w-5 text-omf-green dark:text-emerald-400 shrink-0 mt-0.5" />
                                                ) : (
                                                    <DocumentTextIcon className="h-5 w-5 text-omf-cyan shrink-0 mt-0.5" />
                                                )}
                                                <div className="min-w-0">
                                                    <div className="font-medium text-sm text-gray-900 dark:text-gray-100 break-words">
                                                        {fn}
                                                    </div>
                                                    <span className={`inline-block mt-1 text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded border ${badgeClass}`}>
                                                        {categoryLabel}
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                                                {isPdf && (
                                                    <a
                                                        href={fileUrl}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="px-3 py-1.5 text-xs font-semibold rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:border-omf-cyan hover:text-omf-cyan transition-colors flex items-center gap-1.5"
                                                    >
                                                        <EyeIcon className="h-3.5 w-3.5" />
                                                        Åpne
                                                    </a>
                                                )}
                                                <a
                                                    href={fileUrl}
                                                    download={fn}
                                                    className="px-3 py-1.5 text-xs font-semibold rounded bg-omf-dark dark:bg-omf-cyan text-white hover:opacity-90 transition-opacity flex items-center gap-1.5"
                                                >
                                                    <ArrowDownTrayIcon className="h-3.5 w-3.5" />
                                                    Last ned
                                                </a>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* ØMF-Team Section */}
                    {(isAdmin || (project.team_members && project.team_members.length > 0)) && (
                        <div className="mt-8">
                            <div className="flex justify-between items-center border-b border-omf-lime pb-2 mb-4">
                                <h3 className="text-xl font-bold uppercase text-omf-dark dark:text-gray-100">ØMF-Team</h3>
                                {isAdmin && (
                                    <button
                                        onClick={() => setShowAddTeamModal(true)}
                                        className="text-sm bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 px-3 py-1 rounded text-omf-dark dark:text-gray-200 cursor-pointer"
                                    >
                                        + Legg til person
                                    </button>
                                )}
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {project.team_members && project.team_members.map((member: any) => (
                                    <div key={member.id} className="flex items-start gap-3 p-4 bg-gray-50 dark:bg-gray-700 rounded border border-gray-100 dark:border-gray-600">
                                        <div className="w-12 h-12 bg-gray-200 dark:bg-gray-600 rounded-full flex items-center justify-center text-xl overflow-hidden">
                                            {member.employee?.image_url ?
                                                <img src={getStaticUrl(member.employee.image_url)} className="w-full h-full object-cover" /> :
                                                <span>{member.employee?.name?.charAt(0)}</span>
                                            }
                                        </div>
                                        <div>
                                            {isAdmin ? (
                                                <Link href={`/cv-bank/${member.employee_id}`} className="font-bold text-omf-dark dark:text-white hover:text-omf-cyan hover:underline">
                                                    {member.employee?.name}
                                                </Link>
                                            ) : (
                                                <div className="font-bold text-omf-dark dark:text-white">
                                                    {member.employee?.name}
                                                </div>
                                            )}
                                            <div className="text-sm text-omf-cyan font-semibold uppercase">{member.role}</div>
                                            <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                                                {member.employee?.email && <div>{member.employee.email}</div>}
                                                {member.employee?.phone && <div>{member.employee.phone}</div>}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                                {(!project.team_members || project.team_members.length === 0) && (
                                    <div className="text-gray-500 text-sm italic col-span-2">
                                        Ingen personer lagt til i teamet ennå.
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {/* Sidebar / Facts */}
                <div className="space-y-6">
                    <div className="bg-[#FAF9F6] dark:bg-[#071D30] p-6 rounded-[10px] border border-[#011627]/[0.09] dark:border-white/[0.10] border-t-[3px] border-t-[#02547B] dark:border-t-omf-cyan">
                        <h3 className="text-base font-bold uppercase tracking-[0.04em] text-[#011627] dark:text-white mb-4 border-b border-[#011627]/[0.08] dark:border-white/[0.10] pb-2">
                            Prosjektfakta
                        </h3>

                        <dl className="space-y-3 text-sm">
                            <div className="flex justify-between">
                                <dt className="text-gray-500 dark:text-gray-400">Sted</dt>
                                <dd className="font-medium text-gray-900 dark:text-gray-200">{project.location}</dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-gray-500 dark:text-gray-400">Tidspunkt</dt>
                                <dd className="font-medium text-gray-900 dark:text-gray-200">{project.time_frame}</dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-gray-500 dark:text-gray-400">Areal</dt>
                                <dd className="font-medium text-gray-900 dark:text-gray-200 tabular-nums">
                                    {project.area_m2
                                        ? `${project.area_m2.toLocaleString('no-NO')} m²${
                                              project.area_unit && project.area_unit !== 'NONE'
                                                  ? ` (${project.area_unit})`
                                                  : ''
                                          }`
                                        : '–'}
                                </dd>
                            </div>
                            <div className="flex justify-between items-start">
                                <dt className="text-gray-500 dark:text-gray-400">Kontraktsverdi</dt>
                                <dd className="text-right tabular-nums">
                                    {(() => {
                                        const contractSummary = getContractValueSummary(
                                            project.contract_value_mnok,
                                            project.time_frame
                                        );
                                        if (!contractSummary) {
                                            return (
                                                <span className="font-medium text-gray-900 dark:text-gray-200">
                                                    –
                                                </span>
                                            );
                                        }
                                        return (
                                            <div>
                                                <div className="font-medium text-gray-900 dark:text-gray-200">
                                                    {contractSummary.nominalFormatted}
                                                </div>
                                                <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                                    Indeksreg. ({contractSummary.referenceYear}):{' '}
                                                    <span className="font-semibold text-gray-700 dark:text-gray-300">
                                                        {contractSummary.indexedFormatted}
                                                    </span>
                                                    {contractSummary.isAdjusted &&
                                                    contractSummary.completionYear
                                                        ? ` (+${contractSummary.percentIncrease.toLocaleString('no-NO')} %)`
                                                        : ''}
                                                </div>
                                            </div>
                                        );
                                    })()}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-gray-500 dark:text-gray-400">Entreprise</dt>
                                <dd className="font-medium text-right text-gray-900 dark:text-gray-200">{project.contract_type || '–'}</dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-gray-500 dark:text-gray-400">Utført av</dt>
                                <dd className="font-medium text-right text-gray-900 dark:text-gray-200">{project.performed_by || '–'}</dd>
                            </div>
                            {project.certification && (
                                <div className="flex justify-between gap-3">
                                    <dt className="text-gray-500 dark:text-gray-400 shrink-0">Miljø / Sertifisering</dt>
                                    <dd className="font-medium text-right text-omf-green dark:text-emerald-300">{project.certification}</dd>
                                </div>
                            )}

                            {/* New Contact Fields */}
                            {(project.client) && (
                                <div className="flex justify-between border-t border-gray-100 dark:border-gray-600 pt-2 mt-2">
                                    <dt className="text-gray-500 dark:text-gray-400">Byggherre</dt>
                                    <dd className="font-medium text-right text-gray-900 dark:text-gray-200">{project.client}</dd>
                                </div>
                            )}
                            {(project.contact_person) && (
                                <div className="flex justify-between">
                                    <dt className="text-gray-500 dark:text-gray-400">Kontaktperson</dt>
                                    <dd className="font-medium text-right text-gray-900 dark:text-gray-200">{project.contact_person}</dd>
                                </div>
                            )}
                            {(project.contact_phone) && (
                                <div className="flex justify-between">
                                    <dt className="text-gray-500 dark:text-gray-400">Telefon</dt>
                                    <dd className="font-medium text-right text-gray-900 dark:text-gray-200">{project.contact_phone}</dd>
                                </div>
                            )}
                            {(project.contact_email) && (
                                <div className="flex justify-between">
                                    <dt className="text-gray-500 dark:text-gray-400">Epost</dt>
                                    <dd className="font-medium text-right break-all ml-4 text-gray-900 dark:text-gray-200">{project.contact_email}</dd>
                                </div>
                            )}
                        </dl>
                    </div>

                    {/* PDF Generation Controls */}
                    <div className="bg-omf-dark text-white p-6 rounded-[10px] border border-white/[0.10] border-t-4 border-t-omf-lime shadow-lg">
                        <h3 className="text-lg font-bold mb-4 text-omf-cyan">Lag Referanseark (PDF)</h3>

                        {/* Layout Selector */}
                        <div className="mb-4">
                            <label className="block text-sm font-semibold text-gray-300 mb-1.5">
                                Velg bildeoppsett (Dagens ØMF-mal)
                            </label>
                            <select
                                value={pdfLayout}
                                onChange={(e) => setPdfLayout(e.target.value as ProjectPdfLayoutId)}
                                className="w-full bg-gray-700 text-white border border-gray-600 rounded px-3 py-2 text-sm focus:outline-none focus:border-omf-cyan"
                            >
                                {CLASSIC_OMF_LAYOUTS.map((l) => (
                                    <option key={l.id} value={l.id}>
                                        {l.label}
                                    </option>
                                ))}
                                {(ENABLE_MODERN_PDF_BY_DEFAULT ||
                                    MODERN_OMF_LAYOUTS.some((m) => m.id === pdfLayout)) &&
                                    MODERN_OMF_LAYOUTS.map((l) => (
                                        <option key={l.id} value={l.id}>
                                            {l.label} (på vent)
                                        </option>
                                    ))}
                            </select>
                        </div>

                        {/* Area Unit Selector (BRA / BTA / Kun m²) */}
                        <div className="mb-4">
                            <span className="block text-xs font-semibold uppercase tracking-wider text-gray-300 mb-1.5">
                                Arealbetegnelse i PDF
                            </span>
                            <div className="grid grid-cols-3 gap-1 bg-gray-800 p-1 rounded">
                                {(['BRA', 'BTA', 'NONE'] as AreaUnitType[]).map((unit) => {
                                    const active = (pdfOptions.areaUnit || 'BRA') === unit;
                                    return (
                                        <button
                                            key={unit}
                                            type="button"
                                            onClick={() =>
                                                setPdfOptions({ ...pdfOptions, areaUnit: unit })
                                            }
                                            className={`py-1.5 px-2 text-xs font-semibold rounded transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-omf-cyan ${
                                                active
                                                    ? 'bg-omf-cyan text-white'
                                                    : 'text-gray-300 hover:text-white hover:bg-gray-700'
                                            }`}
                                        >
                                            {unit === 'NONE' ? 'Kun m²' : unit}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Contract Value Mode Selector (Opprinnelig / Indeksregulert / Begge deler) */}
                        {project.contract_value_mnok ? (
                            <div className="mb-5">
                                <span className="block text-xs font-semibold uppercase tracking-wider text-gray-300 mb-1.5">
                                    Kontraktsverdi i PDF
                                </span>
                                <div className="grid grid-cols-3 gap-1 bg-gray-800 p-1 rounded">
                                    {(
                                        [
                                            { id: 'NOMINAL', label: 'Opprinnelig' },
                                            { id: 'INDEXED', label: 'Indeksreg.' },
                                            { id: 'BOTH', label: 'Begge deler' },
                                        ] as { id: ContractValueMode; label: string }[]
                                    ).map((mode) => {
                                        const active =
                                            (pdfOptions.contractValueMode || 'NOMINAL') === mode.id;
                                        return (
                                            <button
                                                key={mode.id}
                                                type="button"
                                                onClick={() =>
                                                    setPdfOptions({
                                                        ...pdfOptions,
                                                        contractValueMode: mode.id,
                                                        showEconomy: true,
                                                    })
                                                }
                                                className={`py-1.5 px-2 text-xs font-semibold rounded transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-omf-cyan ${
                                                    active
                                                        ? 'bg-omf-cyan text-white'
                                                        : 'text-gray-300 hover:text-white hover:bg-gray-700'
                                                }`}
                                            >
                                                {mode.label}
                                            </button>
                                        );
                                    })}
                                </div>
                                {(() => {
                                    const summary = getContractValueSummary(
                                        project.contract_value_mnok,
                                        project.time_frame
                                    );
                                    if (!summary) return null;
                                    const mode = pdfOptions.contractValueMode || 'NOMINAL';
                                    return (
                                        <p className="mt-1.5 text-[11px] text-gray-400 tabular-nums">
                                            {mode === 'NOMINAL' &&
                                                `Viser opprinnelig beløp: ${summary.nominalFormatted}`}
                                            {mode === 'INDEXED' &&
                                                `Viser SSB-indeksreg. (${summary.referenceYear}): ${summary.indexedFormatted}`}
                                            {mode === 'BOTH' &&
                                                `Viser begge: ${summary.nominalFormatted} + indeksreg. ${summary.indexedFormatted}`}
                                        </p>
                                    );
                                })()}
                            </div>
                        ) : null}

                        <div className="space-y-2 mb-6">
                            <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={pdfOptions.showEconomy}
                                    onChange={(e) => setPdfOptions({ ...pdfOptions, showEconomy: e.target.checked })}
                                    className="accent-omf-cyan"
                                />
                                Vis Økonomi (MNOK)
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={pdfOptions.showContact}
                                    onChange={(e) => setPdfOptions({ ...pdfOptions, showContact: e.target.checked })}
                                    className="accent-omf-cyan"
                                />
                                Vis Byggherreinfo
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={pdfOptions.showDescription}
                                    onChange={(e) => setPdfOptions({ ...pdfOptions, showDescription: e.target.checked })}
                                    className="accent-omf-cyan"
                                />
                                Vis Beskrivelse
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={pdfOptions.showRelevance}
                                    onChange={(e) => setPdfOptions({ ...pdfOptions, showRelevance: e.target.checked })}
                                    className="accent-omf-cyan"
                                />
                                Vis Relevans
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={pdfOptions.showRole}
                                    onChange={(e) => setPdfOptions({ ...pdfOptions, showRole: e.target.checked })}
                                    className="accent-omf-cyan"
                                />
                                Vis Firmaets rolle
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={pdfOptions.showChallenges}
                                    onChange={(e) => setPdfOptions({ ...pdfOptions, showChallenges: e.target.checked })}
                                    className="accent-omf-cyan"
                                />
                                Vis Utfordringer
                            </label>
                        </div>

                        <div className="flex gap-2">
                            {/* Preview Button */}
                            <button
                                onClick={() => setShowPreview(true)}
                                disabled={!pdfProject}
                                className="flex-1 py-3 bg-gray-600 text-white font-bold rounded hover:bg-gray-500 transition-colors flex items-center justify-center gap-2"
                            >
                                <EyeIcon className="w-5 h-5" />
                                Vis
                            </button>

                            {/* Download Button */}
                            <button
                                onClick={handleDownloadPdf}
                                disabled={isGeneratingPdf || !pdfProject}
                                className="flex-1 py-3 bg-omf-lime text-omf-dark font-bold rounded hover:bg-opacity-90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {isGeneratingPdf ? 'Lagrer...' : 'Last ned'}
                            </button>
                        </div>
                    </div>

                    {/* Image Selection Info */}
                    {(project.images && project.images.length > 0) && (
                        <div className="bg-gray-50 dark:bg-gray-700 p-4 rounded border border-gray-100 dark:border-gray-600 mt-6">
                            <h4 className="text-sm font-bold text-gray-700 dark:text-gray-200 mb-2">Velg bilder til PDF:</h4>
                            <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
                                Klikk på sirkelen over bildene i galleriet for å velge dem. Hvis ingen velges, brukes hovedbildet.
                            </p>

                            <div className="grid grid-cols-4 gap-2">
                                {project.images.map((img: any, idx: number) => (
                                    <div key={idx} className="relative group aspect-square">
                                        <img
                                            src={resolveImageUrl(img.url)}
                                            className={`w-full h-full object-cover rounded border-2 ${activeImageIndex === idx ? 'border-omf-cyan' : 'border-transparent'}`}
                                            onClick={() => setActiveImageIndex(idx)}
                                        />
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                const newSet = new Set(selectedImageIndices);
                                                if (newSet.has(idx)) {
                                                    newSet.delete(idx);
                                                } else {
                                                    newSet.add(idx);
                                                }
                                                setSelectedImageIndices(newSet);
                                            }}
                                            className={`absolute top-1 right-1 w-6 h-6 rounded-full border border-white flex items-center justify-center shadow-sm ${selectedImageIndices.has(idx) ? 'bg-omf-cyan text-white' : 'bg-gray-800/50 text-transparent hover:bg-gray-800/80'}`}
                                        >
                                            ✓
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Preview Modal */}
            {showPreview && pdfProject && (
                <PDFPreviewModal
                    project={pdfProject}
                    options={pdfOptions}
                    onOptionsChange={setPdfOptions}
                    selectedImages={getSelectedImagesForPdf()}
                    onClose={() => setShowPreview(false)}
                    initialLayout={pdfLayout}
                    onLayoutChange={setPdfLayout}
                />
            )}

            {/* Add Team Member Modal */}
            {showAddTeamModal && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                    <div className="bg-white dark:bg-gray-800 p-8 rounded shadow-xl max-w-md w-full">
                        <h3 className="text-xl font-bold mb-4 text-omf-dark dark:text-white">Legg til person i teamet</h3>

                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-semibold mb-1 dark:text-gray-300">Rolle</label>
                                <select
                                    className="w-full border p-2 rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                                    value={newTeamMember.role}
                                    onChange={(e) => setNewTeamMember({ ...newTeamMember, role: e.target.value })}
                                >
                                    <option value="">Velg rolle...</option>
                                    <option value="Prosjektleder">Prosjektleder</option>
                                    <option value="Anleggsleder">Anleggsleder</option>
                                    <option value="Formann">Formann</option>
                                    <option value="Assisterende prosjektleder">Assisterende prosjektleder</option>
                                    <option value="Prosjektingeniør">Prosjektingeniør</option>
                                    <option value="HMS-leder">HMS-leder</option>
                                    <option value="Kalkulatør">Kalkulatør</option>
                                </select>
                            </div>

                            <div>
                                <label className="block text-sm font-semibold mb-1 dark:text-gray-300">Navn</label>
                                <input
                                    type="text"
                                    className="w-full border p-2 rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                                    value={newTeamMember.name}
                                    onChange={(e) => setNewTeamMember({ ...newTeamMember, name: e.target.value })}
                                    placeholder="F.eks. Ola Nordmann"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-semibold mb-1 dark:text-gray-300">Stilling (Permanent)</label>
                                <input
                                    type="text"
                                    className="w-full border p-2 rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                                    value={newTeamMember.title}
                                    onChange={(e) => setNewTeamMember({ ...newTeamMember, title: e.target.value })}
                                    placeholder="F.eks. Daglig leder (Valgfritt)"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-semibold mb-1 dark:text-gray-300">Selskap</label>
                                <input
                                    type="text"
                                    className="w-full border p-2 rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                                    value={newTeamMember.company}
                                    onChange={(e) => setNewTeamMember({ ...newTeamMember, company: e.target.value })}
                                    placeholder="F.eks. ØMF Wito (Valgfritt)"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-semibold mb-1 dark:text-gray-300">E-post</label>
                                <input
                                    type="email"
                                    className="w-full border p-2 rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                                    value={newTeamMember.email}
                                    onChange={(e) => setNewTeamMember({ ...newTeamMember, email: e.target.value })}
                                    placeholder="navn@omfjeld.no"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-semibold mb-1 dark:text-gray-300">Telefon</label>
                                <input
                                    type="tel"
                                    className="w-full border p-2 rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                                    value={newTeamMember.phone}
                                    onChange={(e) => setNewTeamMember({ ...newTeamMember, phone: e.target.value })}
                                    placeholder="+47 900 00 000"
                                />
                            </div>
                        </div>

                        <div className="flex justify-end gap-2 mt-6">
                            <button
                                onClick={() => setShowAddTeamModal(false)}
                                className="px-4 py-2 text-gray-600 hover:text-gray-800 dark:text-gray-300"
                            >
                                Avbryt
                            </button>
                            <button
                                onClick={submitTeamMember}
                                disabled={isAddingMember || !newTeamMember.role || !newTeamMember.name}
                                className="px-4 py-2 bg-omf-cyan text-white rounded hover:bg-opacity-90 disabled:opacity-50"
                            >
                                {isAddingMember ? 'Lagrer...' : 'Legg til'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
            </div>
        </div>
    );
}
