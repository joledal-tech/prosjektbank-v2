import React from 'react';
import { Page, Text as PdfText, View, Document, StyleSheet, Image } from '@react-pdf/renderer';
// @ts-ignore
import hyphen from 'hyphen';
// @ts-ignore
import nb from 'hyphen/patterns/nb';
import {
    AreaUnitType,
    ContractValueMode,
    formatContractValueForPdf,
    formatNorwegianArea,
} from '../../lib/pdfConfig';

const hyphenator = hyphen(nb);
const safeNorwegianHyphenation = (word: string): string[] => {
    if (!word || word.length < 6 || /[@/\d]/.test(word) || word.includes('.')) {
        return [word];
    }
    return hyphenator(word).split('\u00AD');
};

const Text = (props: any) => (
    <PdfText {...props} hyphenationCallback={safeNorwegianHyphenation} />
);

// Modern ØMF Branding Styles (kept intact "on hold" for future organizational rollout)
const commonStyles = StyleSheet.create({
    page: { flexDirection: 'column', backgroundColor: '#FFFFFF', fontFamily: 'Helvetica' },
    header: {
        height: 60,
        backgroundColor: '#011627',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 40,
        borderBottomWidth: 4,
        borderBottomColor: '#CED600',
    },
    footer: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        height: 40,
        backgroundColor: '#011627',
        justifyContent: 'center',
        alignItems: 'center',
    },
    footerText: { color: '#FFF', fontSize: 8 },
});

const brandingStyles = StyleSheet.create({
    title: {
        fontSize: 16,
        fontWeight: 'heavy',
        color: '#011627',
        marginBottom: 6,
        textTransform: 'uppercase',
        lineHeight: 1.2,
    },
    subtitle: {
        fontSize: 10,
        fontWeight: 'bold',
        color: '#009DE0',
        marginBottom: 20,
        textTransform: 'uppercase',
    },
    sectionHeader: {
        fontSize: 11,
        fontWeight: 'bold',
        color: '#011627',
        marginBottom: 15,
        borderBottomWidth: 2,
        borderBottomColor: '#CED600',
        paddingBottom: 5,
    },
    body: { fontSize: 9, lineHeight: 1.4, color: '#333' },
    label: {
        fontSize: 7.5,
        color: '#888',
        textTransform: 'uppercase',
        fontWeight: 'bold',
        marginBottom: 2,
    },
    value: { fontSize: 9, color: '#333' },
    factContainer: { marginBottom: 10 },
});

const FactItem = ({ label, value }: { label: string; value: any }) =>
    value ? (
        <View style={brandingStyles.factContainer}>
            <Text style={brandingStyles.label}>{label}</Text>
            <Text style={brandingStyles.value}>{value}</Text>
        </View>
    ) : null;

const splitText = (text: string, ratio: number = 0.5) => {
    if (!text) return ['', ''];
    if (text.length < 300) return [text, ''];

    const middle = Math.floor(text.length * ratio);
    const before = text.lastIndexOf('. ', middle);
    const after = text.indexOf('. ', middle);

    let splitIdx = middle;

    if (before !== -1 && after !== -1) {
        splitIdx = middle - before < after - middle ? before + 1 : after + 1;
    } else if (before !== -1) {
        splitIdx = before + 1;
    } else if (after !== -1) {
        splitIdx = after + 1;
    } else {
        const spaceBefore = text.lastIndexOf(' ', middle);
        const spaceAfter = text.indexOf(' ', middle);
        if (spaceBefore !== -1 && spaceAfter !== -1) {
            splitIdx = middle - spaceBefore < spaceAfter - middle ? spaceBefore + 1 : spaceAfter + 1;
        } else if (spaceBefore !== -1) splitIdx = spaceBefore + 1;
        else if (spaceAfter !== -1) splitIdx = spaceAfter + 1;
    }

    return [text.slice(0, splitIdx).trim(), text.slice(splitIdx).trim()];
};

const formatArea = (project: any, options: any) =>
    formatNorwegianArea(project.area_m2, options.areaUnit || project.area_unit || 'BRA');

const formatMnok = (project: any, options?: any) => {
    const info = formatContractValueForPdf(
        project.contract_value_mnok,
        project.time_frame,
        options?.contractValueMode || 'NOMINAL'
    );
    if (!info) return null;
    return info.secondaryLine ? `${info.primaryLine}\n${info.secondaryLine}` : info.primaryLine;
};

const cleanTitle = (name?: string) => (name ? name.replace(/\s+/g, ' ').trim() : '');

const StandardLayout = ({
    project,
    options,
    shouldSplit = false,
    layout,
}: {
    project: any;
    options: any;
    shouldSplit?: boolean;
    layout?: string;
}) => {
    const displayImages =
        project.all_images && project.all_images.length > 0
            ? project.all_images.slice(0, 3)
            : project.image_url
              ? [{ url: project.image_url }]
              : [];

    const imageHeight = (count: number) => {
        if (layout === 'standard_3' && count === 1) return 200;
        if (count === 1) return 350;
        if (count === 2) return 180;
        return 130;
    };
    const h = imageHeight(displayImages.length);

    let descCol1 = project.description || '';
    let descCol2 = '';

    if (shouldSplit) {
        const [d1, d2] = splitText(project.description || '', 0.7);
        descCol1 = d1;
        descCol2 = d2;
    }

    return (
        <View style={{ padding: 40, paddingBottom: 20, flex: 1 }}>
            <View style={{ flexDirection: 'row', marginBottom: 10 }}>
                <View style={{ width: '60%', paddingRight: 20 }}>
                    <Text style={brandingStyles.title}>{cleanTitle(project.name)}</Text>
                    <Text style={[brandingStyles.subtitle, { marginBottom: 10 }]}>
                        {project.location}
                    </Text>

                    <View
                        style={{
                            flexDirection: 'column',
                            gap: 8,
                            marginBottom: 10,
                            alignItems: 'flex-start',
                        }}
                    >
                        {displayImages.map((img: any, index: number) => (
                            <Image
                                key={index}
                                // eslint-disable-next-line jsx-a11y/alt-text
                                style={{
                                    width: '100%',
                                    height: h,
                                    objectFit: 'cover',
                                    objectPosition: 'center',
                                    borderRadius: 2,
                                }}
                                src={img.url}
                            />
                        ))}
                        {displayImages.length === 0 && (
                            <View
                                style={{
                                    width: '100%',
                                    height: 200,
                                    marginBottom: 10,
                                    justifyContent: 'center',
                                    alignItems: 'center',
                                    backgroundColor: '#f9f9f9',
                                }}
                            >
                                <Text style={{ color: '#ccc' }}>Ingen bilde</Text>
                            </View>
                        )}
                    </View>
                </View>

                <View
                    style={{
                        width: '40%',
                        borderLeftWidth: 1,
                        borderLeftColor: '#eee',
                        paddingLeft: 20,
                    }}
                >
                    <Text style={brandingStyles.sectionHeader}>Fakta</Text>
                    <FactItem label="Sted" value={project.location} />
                    <FactItem label="Type bygg" value={project.type} />
                    <FactItem label="Tid" value={project.time_frame} />
                    <FactItem label="Areal" value={formatArea(project, options)} />
                    <FactItem label="Entreprise" value={project.contract_type} />
                    <FactItem label="Utført av" value={project.performed_by} />
                    <FactItem label="Miljøkrav" value={project.certification} />

                    {options.showEconomy && (
                        <View style={{ marginTop: 10 }}>
                            <FactItem label="Kontrakt" value={formatMnok(project, options)} />
                        </View>
                    )}

                    {options.showContact && (
                        <View style={{ marginTop: 10 }}>
                            <Text style={brandingStyles.sectionHeader}>Referanse</Text>
                            <FactItem label="Byggherre" value={project.client} />
                            <FactItem label="Kontaktperson" value={project.contact_person} />
                            <FactItem label="Epost" value={project.contact_email} />
                            <FactItem label="Tlf" value={project.contact_phone} />
                        </View>
                    )}

                    {layout === 'standard_3' && options.showDescription && (
                        <View style={{ marginTop: 10 }}>
                            <Text style={[brandingStyles.sectionHeader, { marginBottom: 10 }]}>
                                Om prosjektet
                            </Text>
                            <Text style={brandingStyles.body}>{descCol1}</Text>
                        </View>
                    )}
                </View>
            </View>

            {shouldSplit &&
                options.showDescription &&
                (!options.showRelevance || !project.relevance) &&
                (!options.showRole || !project.role_description) &&
                (!options.showChallenges || !project.challenges) && (
                    <View style={{ marginBottom: 10 }}>
                        <Text style={[brandingStyles.sectionHeader, { marginBottom: 0 }]}>
                            Om prosjektet
                        </Text>
                    </View>
                )}

            {(options.showDescription || options.showRelevance) && (
                <View style={{ marginTop: 0, flexDirection: 'row', flex: 1 }}>
                    <View style={{ width: '60%', paddingRight: 20 }}>
                        {options.showDescription && layout !== 'standard_3' && (
                            <>
                                {(!shouldSplit ||
                                    (shouldSplit &&
                                        ((options.showRelevance && project.relevance) ||
                                            (options.showRole && project.role_description) ||
                                            (options.showChallenges && project.challenges)))) && (
                                    <Text style={[brandingStyles.sectionHeader, { marginBottom: 10 }]}>
                                        Om prosjektet
                                    </Text>
                                )}
                                <Text style={brandingStyles.body}>{descCol1}</Text>
                            </>
                        )}
                    </View>

                    <View style={{ width: '40%', paddingLeft: 20 }}>
                        {options.showRelevance && project.relevance && (
                            <View style={{ marginBottom: 10 }}>
                                <Text style={[brandingStyles.sectionHeader, { marginBottom: 10 }]}>
                                    Relevans
                                </Text>
                                <Text style={brandingStyles.body}>{project.relevance}</Text>
                            </View>
                        )}

                        {options.showDescription && (
                            <>
                                {descCol2 ? (
                                    <Text style={[brandingStyles.body, { marginBottom: 10 }]}>
                                        {descCol2}
                                    </Text>
                                ) : null}

                                {options.showRole && project.role_description && (
                                    <View style={{ marginBottom: 10 }}>
                                        <Text style={{ ...brandingStyles.body, fontWeight: 'bold' }}>
                                            Firmaets rolle:
                                        </Text>
                                        <Text style={brandingStyles.body}>
                                            {project.role_description}
                                        </Text>
                                    </View>
                                )}

                                {options.showChallenges && project.challenges && (
                                    <View style={{ marginBottom: 10 }}>
                                        <Text style={{ ...brandingStyles.body, fontWeight: 'bold' }}>
                                            Utfordringer:
                                        </Text>
                                        <Text style={brandingStyles.body}>{project.challenges}</Text>
                                    </View>
                                )}
                            </>
                        )}
                    </View>
                </View>
            )}
        </View>
    );
};

const StandardSingleImageLayout = ({ project, options }: { project: any; options: any }) => {
    const displayImages =
        project.all_images && project.all_images.length > 0
            ? project.all_images.slice(0, 1)
            : project.image_url
              ? [{ url: project.image_url }]
              : [];

    const image = displayImages[0];
    const descCol1 = project.description || '';

    return (
        <View style={{ padding: 40, paddingBottom: 60, flex: 1, flexDirection: 'row' }}>
            <View style={{ width: '60%', paddingRight: 20 }}>
                <Text style={brandingStyles.title}>{cleanTitle(project.name)}</Text>
                <Text style={[brandingStyles.subtitle, { marginBottom: 10 }]}>
                    {project.location}
                </Text>

                <View style={{ marginBottom: 20 }}>
                    {image ? (
                        <Image
                            // eslint-disable-next-line jsx-a11y/alt-text
                            style={{
                                width: '100%',
                                height: 350,
                                objectFit: 'cover',
                                objectPosition: 'center',
                                borderRadius: 2,
                            }}
                            src={image.url}
                        />
                    ) : (
                        <View
                            style={{
                                width: '100%',
                                height: 200,
                                justifyContent: 'center',
                                alignItems: 'center',
                                backgroundColor: '#f9f9f9',
                            }}
                        >
                            <Text style={{ color: '#ccc' }}>Ingen bilde</Text>
                        </View>
                    )}
                </View>

                {options.showDescription && (
                    <View>
                        <Text style={[brandingStyles.sectionHeader, { marginBottom: 6 }]}>
                            Om prosjektet
                        </Text>
                        <Text style={brandingStyles.body}>{descCol1}</Text>
                    </View>
                )}
            </View>

            <View
                style={{
                    width: '40%',
                    borderLeftWidth: 1,
                    borderLeftColor: '#eee',
                    paddingLeft: 20,
                }}
            >
                <Text style={brandingStyles.sectionHeader}>Fakta</Text>
                <FactItem label="Sted" value={project.location} />
                <FactItem label="Type bygg" value={project.type} />
                <FactItem label="Tid" value={project.time_frame} />
                <FactItem label="Areal" value={formatArea(project, options)} />
                <FactItem label="Entreprise" value={project.contract_type} />
                <FactItem label="Utført av" value={project.performed_by} />
                <FactItem label="Miljøkrav" value={project.certification} />

                {options.showEconomy && (
                    <View style={{ marginTop: 10 }}>
                        <FactItem label="Kontrakt" value={formatMnok(project, options)} />
                    </View>
                )}

                {options.showContact && (
                    <View style={{ marginTop: 15 }}>
                        <Text style={brandingStyles.sectionHeader}>Referanse</Text>
                        <FactItem label="Byggherre" value={project.client} />
                        <FactItem label="Kontaktperson" value={project.contact_person} />
                        <FactItem label="Epost" value={project.contact_email} />
                        <FactItem label="Tlf" value={project.contact_phone} />
                    </View>
                )}

                {options.showRelevance && project.relevance && (
                    <View style={{ marginTop: 15 }}>
                        <Text style={[brandingStyles.sectionHeader, { marginBottom: 6 }]}>
                            Relevans
                        </Text>
                        <Text style={brandingStyles.body}>{project.relevance}</Text>
                    </View>
                )}

                {options.showRole && project.role_description && (
                    <View style={{ marginTop: 15 }}>
                        <Text style={{ ...brandingStyles.body, fontWeight: 'bold' }}>
                            Firmaets rolle:
                        </Text>
                        <Text style={brandingStyles.body}>{project.role_description}</Text>
                    </View>
                )}

                {options.showChallenges && project.challenges && (
                    <View style={{ marginTop: 15 }}>
                        <Text style={{ ...brandingStyles.body, fontWeight: 'bold' }}>
                            Utfordringer:
                        </Text>
                        <Text style={brandingStyles.body}>{project.challenges}</Text>
                    </View>
                )}
            </View>
        </View>
    );
};

const BottomHeavyLayout = ({ project, options }: { project: any; options: any }) => {
    const displayImages =
        project.all_images && project.all_images.length > 0
            ? project.all_images.slice(0, 2)
            : project.image_url
              ? [{ url: project.image_url }]
              : [];

    return (
        <View style={{ flex: 1 }}>
            <View
                style={{
                    height: '50%',
                    width: '100%',
                    flexDirection: 'row',
                    backgroundColor: '#f0f0f0',
                }}
            >
                {displayImages.map((img: any, index: number) => (
                    <Image
                        key={index}
                        // eslint-disable-next-line jsx-a11y/alt-text
                        style={{
                            width: displayImages.length > 1 ? '50%' : '100%',
                            height: '100%',
                            objectFit: 'cover',
                        }}
                        src={img.url}
                    />
                ))}
                {displayImages.length === 0 && (
                    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ color: '#ccc' }}>Ingen bilde</Text>
                    </View>
                )}
            </View>

            <View style={{ height: '50%', padding: 40, flexDirection: 'row', gap: 30 }}>
                <View style={{ width: '50%' }}>
                    <Text style={brandingStyles.title}>{cleanTitle(project.name)}</Text>
                    <Text style={brandingStyles.subtitle}>{project.location}</Text>
                    {options.showDescription && (
                        <Text style={brandingStyles.body}>{project.description}</Text>
                    )}
                </View>
                <View
                    style={{
                        width: '25%',
                        borderLeftWidth: 1,
                        borderLeftColor: '#eee',
                        paddingLeft: 20,
                    }}
                >
                    <Text style={brandingStyles.sectionHeader}>Fakta</Text>
                    <FactItem label="Sted" value={project.location} />
                    <FactItem label="Type bygg" value={project.type} />
                    <FactItem label="Tid" value={project.time_frame} />
                    <FactItem label="Areal" value={formatArea(project, options)} />
                    <FactItem label="Entreprise" value={project.contract_type} />
                    <FactItem label="Utført av" value={project.performed_by} />
                    <FactItem
                        label="Kontrakt"
                        value={options.showEconomy ? formatMnok(project, options) : null}
                    />
                </View>
                <View
                    style={{
                        width: '25%',
                        borderLeftWidth: 1,
                        borderLeftColor: '#eee',
                        paddingLeft: 20,
                    }}
                >
                    {options.showContact && (
                        <View>
                            <Text style={brandingStyles.sectionHeader}>Referanse</Text>
                            <FactItem label="Byggherre" value={project.client} />
                            <FactItem label="Kontaktperson" value={project.contact_person} />
                            <FactItem label="Epost" value={project.contact_email} />
                            <FactItem label="Tlf" value={project.contact_phone} />
                        </View>
                    )}
                </View>
            </View>
        </View>
    );
};

const TwoColumnLayout = ({ project, options }: { project: any; options: any }) => {
    const displayImages =
        project.all_images && project.all_images.length > 0
            ? project.all_images.slice(0, 3)
            : project.image_url
              ? [{ url: project.image_url }]
              : [];

    return (
        <View style={{ flex: 1, flexDirection: 'row' }}>
            <View
                style={{
                    width: '50%',
                    height: '100%',
                    backgroundColor: '#f0f0f0',
                    flexDirection: 'column',
                }}
            >
                {displayImages.map((img: any, index: number) => (
                    <Image
                        key={index}
                        // eslint-disable-next-line jsx-a11y/alt-text
                        style={{
                            width: '100%',
                            height: `${100 / displayImages.length}%`,
                            objectFit: 'cover',
                            borderBottomWidth: index < displayImages.length - 1 ? 2 : 0,
                            borderBottomColor: '#FFF',
                        }}
                        src={img.url}
                    />
                ))}
            </View>
            <View style={{ width: '50%', padding: 40 }}>
                <View style={{ marginBottom: 20 }}>
                    <Text style={brandingStyles.title}>{cleanTitle(project.name)}</Text>
                    <Text style={brandingStyles.subtitle}>{project.location}</Text>
                </View>

                <View style={{ flexDirection: 'row', gap: 20 }}>
                    <View style={{ flex: 1 }}>
                        <Text style={brandingStyles.sectionHeader}>Fakta</Text>
                        <FactItem label="Sted" value={project.location} />
                        <FactItem label="Type" value={project.type} />
                        <FactItem label="Tid" value={project.time_frame} />
                        <FactItem label="Areal" value={formatArea(project, options)} />
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={brandingStyles.sectionHeader}>Info</Text>
                        <FactItem label="Utført av" value={project.performed_by} />
                        <FactItem
                            label="Kontrakt"
                            value={options.showEconomy ? formatMnok(project, options) : null}
                        />
                    </View>
                </View>

                {options.showDescription && (
                    <View style={{ marginTop: 20, marginBottom: 20 }}>
                        <Text style={brandingStyles.body}>{project.description}</Text>
                    </View>
                )}

                {options.showContact && (
                    <View>
                        <Text style={brandingStyles.sectionHeader}>Referanse</Text>
                        <FactItem label="Byggherre" value={project.client} />
                        <FactItem label="Kontaktperson" value={project.contact_person} />
                        <FactItem label="Epost" value={project.contact_email} />
                    </View>
                )}
            </View>
        </View>
    );
};

const GalleryLayout = ({ project, options }: { project: any; options: any }) => {
    const imagesToShow = project.all_images
        ? project.all_images.slice(0, 4)
        : project.image_url
          ? [{ url: project.image_url }]
          : [];

    return (
        <View style={{ padding: 40 }}>
            <View style={{ marginBottom: 20 }}>
                <Text style={brandingStyles.title}>{cleanTitle(project.name)}</Text>
                <Text style={brandingStyles.subtitle}>{project.location}</Text>
            </View>

            <View
                style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    gap: 10,
                    height: 350,
                    marginBottom: 30,
                }}
            >
                {imagesToShow.map((img: any, idx: number) => (
                    <Image
                        key={idx}
                        // eslint-disable-next-line jsx-a11y/alt-text
                        style={{
                            width: '48%',
                            height: '48%',
                            objectFit: 'cover',
                            borderRadius: 2,
                        }}
                        src={img.url}
                    />
                ))}
            </View>

            <View style={{ flexDirection: 'row', gap: 40 }}>
                <View style={{ width: '60%' }}>
                    {options.showDescription && (
                        <Text style={brandingStyles.body}>{project.description}</Text>
                    )}
                </View>
                <View style={{ width: '40%' }}>
                    <Text style={brandingStyles.sectionHeader}>Fakta</Text>
                    <FactItem label="Sted" value={project.location} />
                    <FactItem label="Tid" value={project.time_frame} />
                    <FactItem label="Areal" value={formatArea(project, options)} />
                    <FactItem
                        label="Kontrakt"
                        value={options.showEconomy ? formatMnok(project, options) : null}
                    />

                    {options.showContact && (
                        <View style={{ marginTop: 20 }}>
                            <Text style={brandingStyles.sectionHeader}>Referanse</Text>
                            <FactItem label="Byggherre" value={project.client} />
                        </View>
                    )}
                </View>
            </View>
        </View>
    );
};

export interface ModernOmfPDFProps {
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
    layout?: string;
    images: string[];
}

export const ModernOmfPDF = ({
    project,
    options,
    layout = 'standard',
    images,
}: ModernOmfPDFProps) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    let projectImages = images.map((url: string) => ({ url }));

    if (layout === 'standard_single_image' && projectImages.length > 0) {
        projectImages = [projectImages[0]];
    }

    const projectWithImages = {
        ...project,
        image_url: projectImages[0]?.url || project.image_url,
        all_images: projectImages,
    };

    const isOldColor =
        layout === 'standard_old' ||
        layout === 'standard_single_image' ||
        layout === 'standard_2' ||
        layout === 'standard_3';

    const headerStyle = {
        ...commonStyles.header,
        backgroundColor: isOldColor ? '#00537c' : commonStyles.header.backgroundColor,
        borderBottomWidth: isOldColor ? 0 : commonStyles.header.borderBottomWidth,
        borderBottomColor: isOldColor ? 'transparent' : commonStyles.header.borderBottomColor,
    };

    const footerStyle = {
        ...commonStyles.footer,
        backgroundColor: isOldColor ? '#00537c' : commonStyles.footer.backgroundColor,
    };

    const logoSrc = `${origin}${isOldColor ? '/om-fjeld-logo-v2.png' : '/omf-symbol.png'}`;
    const logoStyle = {
        width: isOldColor ? 80 : 70,
        objectFit: 'contain' as const,
    };

    return (
        <Document>
            <Page size="A4" style={commonStyles.page}>
                <View style={headerStyle}>
                    {/* eslint-disable-next-line jsx-a11y/alt-text */}
                    <Image src={logoSrc} style={logoStyle} />
                    <Text style={{ color: 'white', fontSize: 10 }}>Prosjektreferanse</Text>
                </View>

                {(layout === 'standard' ||
                    layout === 'standard_old' ||
                    layout === 'standard_2' ||
                    layout === 'standard_3') && (
                    <StandardLayout
                        project={projectWithImages}
                        options={options}
                        shouldSplit={layout === 'standard_2'}
                        layout={layout}
                    />
                )}
                {layout === 'standard_single_image' && (
                    <StandardSingleImageLayout project={projectWithImages} options={options} />
                )}
                {layout === 'bottomHeavy' && (
                    <BottomHeavyLayout project={projectWithImages} options={options} />
                )}
                {layout === 'twoColumn' && (
                    <TwoColumnLayout project={projectWithImages} options={options} />
                )}
                {layout === 'gallery' && (
                    <GalleryLayout project={projectWithImages} options={options} />
                )}

                <View style={footerStyle}>
                    <Text style={commonStyles.footerText}>www.omfjeld.no</Text>
                </View>
            </Page>
        </Document>
    );
};
