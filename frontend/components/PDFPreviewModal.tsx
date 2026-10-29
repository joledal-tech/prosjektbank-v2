import React, { useState, useEffect, useId } from 'react';
import { ProjectPDF } from './ProjectPDF';
import { pdf } from '@react-pdf/renderer';
import { XMarkIcon, ArrowDownTrayIcon } from '@heroicons/react/24/outline';
import { saveAs } from 'file-saver';
import {
    AreaUnitType,
    CLASSIC_OMF_LAYOUTS,
    ContractValueMode,
    DEFAULT_PDF_LAYOUT,
    ENABLE_MODERN_PDF_BY_DEFAULT,
    getContractValueSummary,
    isModernLayout,
    MODERN_OMF_LAYOUTS,
    ProjectPdfLayoutId,
} from '../lib/pdfConfig';

interface PDFPreviewModalProps {
    project: any;
    options: any;
    onOptionsChange?: (nextOptions: any) => void;
    selectedImages: string[];
    onClose: () => void;
    initialLayout?: ProjectPdfLayoutId | string;
    onLayoutChange?: (nextLayout: ProjectPdfLayoutId) => void;
}

export const PDFPreviewModal = ({
    project,
    options,
    onOptionsChange,
    selectedImages,
    onClose,
    initialLayout = DEFAULT_PDF_LAYOUT,
    onLayoutChange,
}: PDFPreviewModalProps) => {
    const demoToggleId = useId();

    const [showModernDemo, setShowModernDemo] = useState<boolean>(() => {
        if (ENABLE_MODERN_PDF_BY_DEFAULT || isModernLayout(initialLayout)) return true;
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            return params.get('previewNewProfile') === '1';
        }
        return false;
    });

    const [activeLayout, setActiveLayout] = useState<ProjectPdfLayoutId>(
        (initialLayout as ProjectPdfLayoutId) || DEFAULT_PDF_LAYOUT
    );
    const [localAreaUnit, setLocalAreaUnit] = useState<AreaUnitType>(
        options?.areaUnit || project?.area_unit || 'BRA'
    );
    const [localContractValueMode, setLocalContractValueMode] = useState<ContractValueMode>(
        options?.contractValueMode || 'NOMINAL'
    );
    const [pdfUrl, setPdfUrl] = useState<string | null>(null);
    const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
    const [loading, setLoading] = useState(true);

    const effectiveOptions = {
        ...options,
        areaUnit: onOptionsChange ? options.areaUnit || localAreaUnit : localAreaUnit,
        contractValueMode: onOptionsChange
            ? options.contractValueMode || localContractValueMode
            : localContractValueMode,
    };

    const handleSelectLayout = (layoutId: ProjectPdfLayoutId) => {
        setActiveLayout(layoutId);
        onLayoutChange?.(layoutId);
    };

    const handleAreaUnitChange = (unit: AreaUnitType) => {
        setLocalAreaUnit(unit);
        if (onOptionsChange) {
            onOptionsChange({ ...options, areaUnit: unit });
        }
    };

    const handleContractValueModeChange = (mode: ContractValueMode) => {
        setLocalContractValueMode(mode);
        if (onOptionsChange) {
            onOptionsChange({ ...options, contractValueMode: mode, showEconomy: true });
        }
    };

    const handleToggleModernDemo = (checked: boolean) => {
        setShowModernDemo(checked);
        if (!checked && isModernLayout(activeLayout)) {
            handleSelectLayout('classic_auto');
        } else if (checked && !isModernLayout(activeLayout)) {
            handleSelectLayout('standard');
        }
    };

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [onClose]);

    useEffect(() => {
        let isMounted = true;
        let createdUrl: string | null = null;

        const generatePreview = async () => {
            setLoading(true);
            try {
                const blob = await pdf(
                    <ProjectPDF
                        project={project}
                        options={effectiveOptions}
                        layout={activeLayout}
                        selectedImages={selectedImages}
                    />
                ).toBlob();

                createdUrl = URL.createObjectURL(blob);

                if (isMounted) {
                    setPdfUrl(createdUrl);
                    setPdfBlob(blob);
                    setLoading(false);
                } else {
                    URL.revokeObjectURL(createdUrl);
                }
            } catch (error) {
                console.error('Preview generation failed:', error);
                if (isMounted) setLoading(false);
            }
        };

        generatePreview();

        return () => {
            isMounted = false;
            if (createdUrl) URL.revokeObjectURL(createdUrl);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        activeLayout,
        project,
        options.showEconomy,
        options.showContact,
        options.showDescription,
        options.showRole,
        options.showRelevance,
        options.showChallenges,
        effectiveOptions.areaUnit,
        effectiveOptions.contractValueMode,
        selectedImages,
    ]);

    const currentAreaUnit = effectiveOptions.areaUnit || 'BRA';
    const currentContractValueMode = effectiveOptions.contractValueMode || 'NOMINAL';
    const contractSummary = getContractValueSummary(
        project?.contract_value_mnok,
        project?.time_frame
    );

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-2xl w-full max-w-6xl h-[92vh] flex overflow-hidden border border-black/10 dark:border-white/10">
                {/* Sidebar Controls */}
                <div className="w-72 bg-gray-50 dark:bg-gray-900 border-r border-gray-200 dark:border-gray-700 flex flex-col">
                    <div className="px-4 py-3.5 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
                        <div>
                            <h2 className="font-bold text-gray-900 dark:text-white text-base">
                                Referanseark (PDF)
                            </h2>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                Dagens offisielle ØMF-layout
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Lukk forhåndsvisning"
                            className="p-1 rounded text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-omf-cyan"
                        >
                            <XMarkIcon className="w-5 h-5" />
                        </button>
                    </div>

                    {/* Area Unit Selector (BRA / BTA / Kun m²) */}
                    <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 space-y-3">
                        <div>
                            <span className="block text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
                                Volum / areal-betegnelse
                            </span>
                            <div className="grid grid-cols-3 gap-1 bg-gray-200/70 dark:bg-gray-800 p-1 rounded-md">
                                {(['BRA', 'BTA', 'NONE'] as AreaUnitType[]).map((unit) => {
                                    const isActive = currentAreaUnit === unit;
                                    return (
                                        <button
                                            key={unit}
                                            type="button"
                                            onClick={() => handleAreaUnitChange(unit)}
                                            className={`py-1 px-2 text-xs font-semibold rounded transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-omf-cyan ${
                                                isActive
                                                    ? 'bg-white dark:bg-gray-700 text-omf-dark dark:text-white shadow-xs'
                                                    : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                                            }`}
                                        >
                                            {unit === 'NONE' ? 'Kun m²' : unit}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Contract Value Mode Selector */}
                        {contractSummary ? (
                            <div>
                                <span className="block text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
                                    Kontraktsverdi i PDF
                                </span>
                                <div className="grid grid-cols-3 gap-1 bg-gray-200/70 dark:bg-gray-800 p-1 rounded-md">
                                    {(
                                        [
                                            { id: 'NOMINAL', label: 'Opprinnelig' },
                                            { id: 'INDEXED', label: 'Indeksreg.' },
                                            { id: 'BOTH', label: 'Begge' },
                                        ] as { id: ContractValueMode; label: string }[]
                                    ).map((mode) => {
                                        const isActive = currentContractValueMode === mode.id;
                                        return (
                                            <button
                                                key={mode.id}
                                                type="button"
                                                onClick={() =>
                                                    handleContractValueModeChange(mode.id)
                                                }
                                                className={`py-1 px-1.5 text-xs font-semibold rounded transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-omf-cyan ${
                                                    isActive
                                                        ? 'bg-white dark:bg-gray-700 text-omf-dark dark:text-white shadow-xs'
                                                        : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                                                }`}
                                            >
                                                {mode.label}
                                            </button>
                                        );
                                    })}
                                </div>
                                <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400 tabular-nums">
                                    {currentContractValueMode === 'NOMINAL' &&
                                        `${contractSummary.nominalFormatted} (opprinnelig)`}
                                    {currentContractValueMode === 'INDEXED' &&
                                        `${contractSummary.indexedFormatted} (SSB ${contractSummary.referenceYear})`}
                                    {currentContractValueMode === 'BOTH' &&
                                        `${contractSummary.nominalFormatted} + ${contractSummary.indexedFormatted}`}
                                </p>
                            </div>
                        ) : null}
                    </div>

                    {/* Layout List */}
                    <div className="flex-1 overflow-y-auto p-4 space-y-2">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">
                            Bildeoppsett (Dagens ØMF-mal)
                        </div>

                        {CLASSIC_OMF_LAYOUTS.map((layout) => {
                            const isSelected = activeLayout === layout.id;
                            return (
                                <button
                                    key={layout.id}
                                    type="button"
                                    onClick={() => handleSelectLayout(layout.id)}
                                    className={`w-full text-left px-3.5 py-2.5 rounded-md border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-omf-cyan ${
                                        isSelected
                                            ? 'bg-[#02547B] text-white border-[#02547B]'
                                            : 'bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200 border-gray-200 dark:border-gray-700 hover:border-[#02547B]/60 hover:bg-gray-50 dark:hover:bg-gray-750'
                                    }`}
                                >
                                    <span className="font-semibold text-sm block">
                                        {layout.label}
                                    </span>
                                    <span
                                        className={`text-xs block mt-0.5 ${
                                            isSelected
                                                ? 'text-white/85'
                                                : 'text-gray-500 dark:text-gray-400'
                                        }`}
                                    >
                                        {layout.description}
                                    </span>
                                </button>
                            );
                        })}

                        {showModernDemo && (
                            <div className="pt-3 mt-3 border-t border-dashed border-gray-300 dark:border-gray-700 space-y-2">
                                <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-semibold uppercase tracking-wider text-omf-cyan">
                                        Ny profil (utkast)
                                    </span>
                                    <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                                        På vent
                                    </span>
                                </div>

                                {MODERN_OMF_LAYOUTS.map((layout) => {
                                    const isSelected = activeLayout === layout.id;
                                    return (
                                        <button
                                            key={layout.id}
                                            type="button"
                                            onClick={() => handleSelectLayout(layout.id)}
                                            className={`w-full text-left px-3.5 py-2.5 rounded-md border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-omf-cyan ${
                                                isSelected
                                                    ? 'bg-omf-cyan text-white border-omf-cyan'
                                                    : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-omf-cyan'
                                            }`}
                                        >
                                            <span className="font-semibold text-sm block">
                                                {layout.label}
                                            </span>
                                            <span
                                                className={`text-xs block mt-0.5 ${
                                                    isSelected
                                                        ? 'text-white/85'
                                                        : 'text-gray-500 dark:text-gray-400'
                                                }`}
                                            >
                                                {layout.description}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Discreet Demo Switch + Primary Actions */}
                    <div className="p-4 border-t border-gray-200 dark:border-gray-700 space-y-2.5">
                        <label
                            htmlFor={demoToggleId}
                            className="flex items-center justify-between gap-2 min-h-[36px] px-2 py-1 rounded text-xs text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer select-none"
                        >
                            <span>Demo: Vis ny profil (på vent)</span>
                            <input
                                id={demoToggleId}
                                type="checkbox"
                                checked={showModernDemo}
                                onChange={(e) => handleToggleModernDemo(e.target.checked)}
                                className="w-4 h-4 accent-omf-cyan cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-omf-cyan"
                            />
                        </label>

                        <button
                            type="button"
                            onClick={() => {
                                if (pdfBlob) {
                                    const safeName = (project.name || 'prosjekt')
                                        .replace(/\s+/g, ' ')
                                        .trim()
                                        .replace(/\s+/g, '_');
                                    saveAs(pdfBlob, `${safeName}_referanse.pdf`);
                                }
                            }}
                            disabled={!pdfBlob || loading}
                            className="w-full py-2.5 bg-[#02547B] hover:bg-[#024566] text-white font-semibold text-sm rounded-md transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-omf-cyan"
                        >
                            <ArrowDownTrayIcon className="w-4 h-4" />
                            Last ned PDF
                        </button>

                        <button
                            type="button"
                            onClick={onClose}
                            className="w-full py-2 bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-white text-sm font-medium rounded-md hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-omf-cyan"
                        >
                            Lukk
                        </button>
                    </div>
                </div>

                {/* Preview Area */}
                <div className="flex-1 bg-neutral-800 flex flex-col items-center justify-center p-6 relative">
                    {loading && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/35 z-10">
                            <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-white"></div>
                        </div>
                    )}

                    {pdfUrl ? (
                        <iframe
                            src={`${pdfUrl}#toolbar=0&view=FitV`}
                            className="w-full h-full rounded shadow-xl bg-white"
                            title="Forhåndsvisning av prosjektreferanse"
                        />
                    ) : (
                        !loading && (
                            <div className="text-gray-300 text-sm">
                                Kunne ikke generere forhåndsvisning
                            </div>
                        )
                    )}
                </div>
            </div>
        </div>
    );
};
