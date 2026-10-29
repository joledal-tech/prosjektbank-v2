import React from 'react';
import {
    AreaUnitType,
    ContractValueMode,
    DEFAULT_PDF_LAYOUT,
    isModernLayout,
    ProjectPdfLayoutId,
} from '../lib/pdfConfig';
import { ClassicOmfPDF } from './pdf/ClassicOmfPDF';
import { ModernOmfPDF } from './pdf/ModernOmfPDF';

export interface ProjectPDFProps {
    project: any;
    options: {
        showEconomy: boolean;
        showContact: boolean;
        showDescription: boolean;
        showRole?: boolean;
        showRelevance?: boolean;
        showChallenges?: boolean;
        areaUnit?: AreaUnitType;
        contractValueMode?: ContractValueMode;
    };
    layout?: ProjectPdfLayoutId | string;
    selectedImages?: string[];
}

export const ProjectPDF = ({
    project,
    options,
    layout = DEFAULT_PDF_LAYOUT,
    selectedImages = [],
}: ProjectPDFProps) => {
    const resolvedImages: string[] =
        selectedImages && selectedImages.length > 0
            ? selectedImages.filter(Boolean)
            : project?.images && project.images.length > 0
              ? project.images.map((img: any) => img?.url).filter(Boolean)
              : project?.image_url
                ? [project.image_url]
                : [];

    if (isModernLayout(layout)) {
        return (
            <ModernOmfPDF
                project={project}
                options={options}
                layout={layout}
                images={resolvedImages}
            />
        );
    }

    return (
        <ClassicOmfPDF
            project={project}
            options={options}
            layout={layout}
            images={resolvedImages}
        />
    );
};
