import React from 'react';
import { Page, Text as PdfText, View, Document, StyleSheet, Image, Font } from '@react-pdf/renderer';
// @ts-ignore
import hyphen from 'hyphen';
// @ts-ignore
import nb from 'hyphen/patterns/nb';
import {
    AreaUnitType,
    ClassicLayoutId,
    ContractValueMode,
    formatClassicTitle,
    formatContractValueForPdf,
    formatNorwegianArea,
    resolveClassicLayout,
} from '../../lib/pdfConfig';

const hyphenator = hyphen(nb);

// Hyphenate ordinary Norwegian prose words, never emails, URLs, numbers, or short words
const safeNorwegianHyphenation = (word: string): string[] => {
    if (!word || word.length < 6 || /[@/\d]/.test(word) || word.includes('.')) {
        return [word];
    }
    return hyphenator(word).split('\u00AD');
};

const noHyphenation = (word: string): string[] => [word];

let isLatoRegistered = false;
function ensureLatoRegistered() {
    if (isLatoRegistered) return;
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    Font.register({
        family: 'Lato',
        fonts: [
            { src: `${origin}/fonts/Lato-Light.ttf`, fontWeight: 300 },
            { src: `${origin}/fonts/Lato-Regular.ttf`, fontWeight: 400 },
            { src: `${origin}/fonts/Lato-Italic.ttf`, fontWeight: 400, fontStyle: 'italic' },
            { src: `${origin}/fonts/Lato-Bold.ttf`, fontWeight: 700 },
        ],
    });
    isLatoRegistered = true;
}

const Text = ({ disableHyphenation = false, ...props }: any) => (
    <PdfText
        {...props}
        hyphenationCallback={disableHyphenation ? noHyphenation : safeNorwegianHyphenation}
    />
);

// Official ØMF Classic Corporate Colors & Master Grid (595.28 x 841.89 pt A4)
// Left margin: 85 pt | Right margin: 57 pt | Content width: 453 pt
const OMF_CLASSIC_BLUE = '#02547B';
const CONTENT_LEFT = 85;
const CONTENT_RIGHT = 57;
const CONTENT_WIDTH = 453;

const styles = StyleSheet.create({
    page: {
        flexDirection: 'column',
        backgroundColor: '#FFFFFF',
        fontFamily: 'Lato',
        color: '#000000',
        paddingBottom: 68, // Reserves room above 59.5 pt footer
    },
    header: {
        height: 100,
        backgroundColor: OMF_CLASSIC_BLUE,
        flexDirection: 'row',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        paddingLeft: CONTENT_LEFT,
        paddingRight: CONTENT_RIGHT,
        paddingBottom: 17,
    },
    headerTitle: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: 700,
        letterSpacing: 0.3,
    },
    headerLogo: {
        width: 88,
        height: 51,
        objectFit: 'contain',
    },
    bodyContainer: {
        paddingLeft: CONTENT_LEFT,
        paddingRight: CONTENT_RIGHT,
        paddingTop: 34,
        flex: 1,
    },
    titleBlock: {
        marginBottom: 16,
    },
    projectTitle: {
        fontSize: 21,
        fontWeight: 700,
        color: '#000000',
        lineHeight: 1.15,
        marginBottom: 4,
    },
    projectLocation: {
        fontSize: 11,
        fontWeight: 300,
        color: '#000000',
        textTransform: 'uppercase',
        letterSpacing: 0.2,
    },
    photoFrame: {
        borderWidth: 0.75,
        borderColor: '#000000',
        backgroundColor: '#F4F4F4',
        overflow: 'hidden',
    },
    photoImg: {
        width: '100%',
        height: '100%',
        objectFit: 'cover',
        objectPosition: 'center',
    },
    emptyPhotoBox: {
        width: CONTENT_WIDTH,
        height: 190,
        borderWidth: 0.75,
        borderColor: '#CCCCCC',
        backgroundColor: '#F9F9F9',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 18,
    },
    columnsRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
    },
    leftTextCol: {
        width: 266,
        marginRight: 22,
    },
    rightFactsCol: {
        width: 165,
    },
    paragraph: {
        fontSize: 10,
        fontWeight: 400,
        lineHeight: 1.35,
        color: '#000000',
        marginBottom: 7,
    },
    leftSubheading: {
        fontSize: 10,
        fontWeight: 700,
        color: '#000000',
        marginBottom: 2,
    },
    factGroup: {
        marginBottom: 9,
    },
    factLabel: {
        fontSize: 10,
        fontWeight: 700,
        color: '#000000',
        marginBottom: 1.5,
    },
    factValue: {
        fontSize: 10,
        fontWeight: 400,
        color: '#000000',
        lineHeight: 1.25,
    },
    contactSubLine: {
        fontSize: 9.5,
        fontWeight: 400,
        color: '#000000',
        lineHeight: 1.28,
    },
    contactMetaLine: {
        fontSize: 9,
        fontWeight: 400,
        color: '#000000',
        lineHeight: 1.28,
    },
    footer: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        height: 59.5,
        backgroundColor: OMF_CLASSIC_BLUE,
        justifyContent: 'center',
        alignItems: 'center',
    },
    footerText: {
        color: '#FFFFFF',
        fontSize: 11,
        fontStyle: 'italic',
    },
});

interface ClassicFactProps {
    label: string;
    value?: string | null;
    subValue?: string | null;
}

const ClassicFact = ({ label, value, subValue }: ClassicFactProps) => {
    if (!value) return null;
    return (
        <View style={styles.factGroup}>
            <Text disableHyphenation style={styles.factLabel}>
                {label}
            </Text>
            <Text style={styles.factValue}>{value}</Text>
            {subValue ? (
                <Text style={[styles.contactMetaLine, { color: '#333333', marginTop: 1 }]}>
                    {subValue}
                </Text>
            ) : null}
        </View>
    );
};

const FramedPhoto = ({ src, width, height }: { src: string; width: number; height: number }) => (
    <View style={[styles.photoFrame, { width, height }]}>
        {/* eslint-disable-next-line jsx-a11y/alt-text */}
        <Image src={src} style={styles.photoImg} />
    </View>
);

function splitParagraphs(text?: string | null): string[] {
    if (!text) return [];
    return text
        .replace(/\r\n/g, '\n')
        .split(/\n\s*\n/)
        .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
        .filter(Boolean);
}

export interface ClassicOmfPDFProps {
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
    layout?: ClassicLayoutId | string;
    images: string[];
}

export const ClassicOmfPDF = ({
    project,
    options,
    layout = 'classic_auto',
    images,
}: ClassicOmfPDFProps) => {
    ensureLatoRegistered();

    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const logoUrl = `${origin}/omf-logo-classic-white.png`;

    // Determine effective classic layout based on user choice + available image count
    let requestedMode = resolveClassicLayout(layout, images.length);
    let activeImages = [...images];

    if (requestedMode === 'classic_1_wide') {
        activeImages = activeImages.slice(0, 1);
    } else if (requestedMode === 'classic_2_side' || requestedMode === 'classic_2_left') {
        activeImages = activeImages.slice(0, 2);
        if (activeImages.length === 1 && requestedMode === 'classic_2_side') {
            requestedMode = 'classic_1_wide';
        }
    } else {
        // 3-image modes: gracefully adapt if project has fewer than 3 images
        activeImages = activeImages.slice(0, 3);
        if (activeImages.length === 2) {
            requestedMode = 'classic_2_side';
        } else if (activeImages.length === 1) {
            requestedMode = 'classic_1_wide';
        }
    }

    // Calculate total text density in left column to adapt image height & font size (1-page A4 guarantee)
    const descParagraphs = options.showDescription ? splitParagraphs(project.description) : [];
    const roleText = options.showRole && project.role_description ? project.role_description.trim() : '';
    const relevanceText = options.showRelevance && project.relevance ? project.relevance.trim() : '';
    const challengesText = options.showChallenges && project.challenges ? project.challenges.trim() : '';

    const totalLeftChars =
        (options.showDescription ? (project.description || '').length : 0) +
        (roleText ? roleText.length + 35 : 0) +
        (relevanceText ? relevanceText.length + 20 : 0) +
        (challengesText ? challengesText.length + 20 : 0);

    const isDenseText = totalLeftChars > 900;
    const isVeryDenseText = totalLeftChars > 1250;

    const bodyFontSize = isVeryDenseText ? 9.2 : isDenseText ? 9.6 : 10;
    const bodyLineHeight = isVeryDenseText ? 1.28 : 1.35;

    // Image band heights calibrated to match the 27 official ØMF sheets while preventing page 2 overflow
    const wideHeight = isVeryDenseText ? 182 : isDenseText ? 208 : 242;
    const mosaicHeight = isVeryDenseText ? 176 : isDenseText ? 196 : 214;
    const gap = 10;
    const stackedSmallHeight = (mosaicHeight - gap) / 2;

    const areaFormatted = formatNorwegianArea(
        project.area_m2,
        options.areaUnit || project.area_unit || 'BRA'
    );
    const contractPdfValue = options.showEconomy
        ? formatContractValueForPdf(
              project.contract_value_mnok,
              project.time_frame,
              options.contractValueMode || 'NOMINAL'
          )
        : null;

    const cleanPerson = project.contact_person
        ? project.contact_person.replace(/^v\s*\/?\s*/i, '').trim()
        : '';
    const cleanPhone = (project.contact_phone || '').trim();
    const cleanEmail = (project.contact_email || '').trim();
    const hasContact =
        options.showContact && Boolean(project.client || cleanPerson || cleanPhone || cleanEmail);

    const combinedPhoneEmail =
        cleanPhone && cleanEmail ? `(t. ${cleanPhone} / ${cleanEmail})` : '';
    const wrapContactEmailToNextLine = combinedPhoneEmail.length > 31;

    const renderFactsBlock = () => (
        <>
            <ClassicFact label="Type" value={project.type} />
            <ClassicFact label="Tid for utførelse" value={project.time_frame} />
            <ClassicFact label="Entrepriseform" value={project.contract_type} />
            <ClassicFact label="Utført av:" value={project.performed_by} />
            <ClassicFact label="Volum/areal" value={areaFormatted} />
            {contractPdfValue ? (
                <ClassicFact
                    label={contractPdfValue.label}
                    value={contractPdfValue.primaryLine}
                    subValue={contractPdfValue.secondaryLine}
                />
            ) : null}

            {hasContact && (
                <View style={[styles.factGroup, { marginTop: 2 }]}>
                    <Text disableHyphenation style={styles.factLabel}>
                        Oppdragsgiver/kontakt
                    </Text>
                    {project.client ? (
                        <Text style={styles.factValue}>{project.client}</Text>
                    ) : null}
                    {cleanPerson ? (
                        <Text style={styles.contactSubLine}>{`v / ${cleanPerson}`}</Text>
                    ) : null}
                    {cleanPhone && cleanEmail ? (
                        wrapContactEmailToNextLine ? (
                            <>
                                <Text disableHyphenation style={styles.contactMetaLine}>
                                    {`(t. ${cleanPhone} /`}
                                </Text>
                                <Text disableHyphenation style={styles.contactMetaLine}>
                                    {`${cleanEmail})`}
                                </Text>
                            </>
                        ) : (
                            <Text disableHyphenation style={styles.contactMetaLine}>
                                {combinedPhoneEmail}
                            </Text>
                        )
                    ) : cleanPhone ? (
                        <Text disableHyphenation style={styles.contactMetaLine}>
                            {`(t. ${cleanPhone})`}
                        </Text>
                    ) : cleanEmail ? (
                        <Text disableHyphenation style={styles.contactMetaLine}>
                            {`(${cleanEmail})`}
                        </Text>
                    ) : null}
                </View>
            )}
        </>
    );

    const renderLeftProse = () => (
        <>
            {descParagraphs.map((para, idx) => (
                <Text
                    key={idx}
                    style={[
                        styles.paragraph,
                        { fontSize: bodyFontSize, lineHeight: bodyLineHeight },
                    ]}
                >
                    {para}
                </Text>
            ))}

            {roleText ? (
                <View style={{ marginTop: descParagraphs.length > 0 ? 6 : 0, marginBottom: 7 }}>
                    <Text style={[styles.leftSubheading, { fontSize: bodyFontSize }]}>
                        Firmaets rolle i prosjektet:
                    </Text>
                    <Text
                        style={[
                            styles.paragraph,
                            { fontSize: bodyFontSize, lineHeight: bodyLineHeight, marginBottom: 0 },
                        ]}
                    >
                        {roleText}
                    </Text>
                </View>
            ) : null}

            {relevanceText ? (
                <View style={{ marginTop: 6, marginBottom: 7 }}>
                    <Text style={[styles.leftSubheading, { fontSize: bodyFontSize }]}>
                        Relevans
                    </Text>
                    <Text
                        style={[
                            styles.paragraph,
                            { fontSize: bodyFontSize, lineHeight: bodyLineHeight, marginBottom: 0 },
                        ]}
                    >
                        {relevanceText}
                    </Text>
                </View>
            ) : null}

            {challengesText ? (
                <View style={{ marginTop: 6 }}>
                    <Text style={[styles.leftSubheading, { fontSize: bodyFontSize }]}>
                        Utfordringer
                    </Text>
                    <Text
                        style={[
                            styles.paragraph,
                            { fontSize: bodyFontSize, lineHeight: bodyLineHeight, marginBottom: 0 },
                        ]}
                    >
                        {challengesText}
                    </Text>
                </View>
            ) : null}
        </>
    );

    return (
        <Document>
            <Page size="A4" style={styles.page}>
                {/* Official ØMF Blue Header: PROSJEKTREFERANSE left, ØMF / Ø.M. FJELD logo right */}
                <View style={styles.header}>
                    <Text disableHyphenation style={styles.headerTitle}>
                        PROSJEKTREFERANSE
                    </Text>
                    {/* eslint-disable-next-line jsx-a11y/alt-text */}
                    <Image src={logoUrl} style={styles.headerLogo} />
                </View>

                <View style={styles.bodyContainer}>
                    {/* Title & Location Block */}
                    <View style={styles.titleBlock}>
                        <Text style={styles.projectTitle}>
                            {formatClassicTitle(project.name)}
                        </Text>
                        {project.location ? (
                            <Text disableHyphenation style={styles.projectLocation}>
                                {project.location.trim()}
                            </Text>
                        ) : null}
                    </View>

                    {/* Special Layout: classic_2_left (HRA-style: 2 stacked images on left, facts beside bottom image) */}
                    {requestedMode === 'classic_2_left' && activeImages.length > 0 ? (
                        <View style={styles.columnsRow}>
                            <View style={{ width: 274, marginRight: 14 }}>
                                <View style={{ flexDirection: 'column', gap: 8, marginBottom: 16 }}>
                                    {activeImages.map((src, i) => (
                                        <FramedPhoto
                                            key={i}
                                            src={src}
                                            width={274}
                                            height={activeImages.length === 1 ? 200 : isDenseText ? 118 : 134}
                                        />
                                    ))}
                                </View>
                                {renderLeftProse()}
                            </View>
                            <View style={{ width: 165, paddingTop: activeImages.length > 1 ? 142 : 0 }}>
                                {renderFactsBlock()}
                            </View>
                        </View>
                    ) : (
                        <>
                            {/* Full-Width Photo Band (453 pt) above both text and facts columns */}
                            {activeImages.length === 0 ? (
                                <View style={styles.emptyPhotoBox}>
                                    <Text style={{ fontSize: 10, color: '#888888' }}>
                                        Ingen bilde valgt
                                    </Text>
                                </View>
                            ) : requestedMode === 'classic_1_wide' ? (
                                <View style={{ marginBottom: 18 }}>
                                    <FramedPhoto
                                        src={activeImages[0]}
                                        width={CONTENT_WIDTH}
                                        height={wideHeight}
                                    />
                                </View>
                            ) : requestedMode === 'classic_2_side' ? (
                                <View
                                    style={{
                                        flexDirection: 'row',
                                        justifyContent: 'space-between',
                                        marginBottom: 18,
                                    }}
                                >
                                    <FramedPhoto
                                        src={activeImages[0]}
                                        width={(CONTENT_WIDTH - gap) / 2}
                                        height={mosaicHeight}
                                    />
                                    <FramedPhoto
                                        src={activeImages[1]}
                                        width={(CONTENT_WIDTH - gap) / 2}
                                        height={mosaicHeight}
                                    />
                                </View>
                            ) : requestedMode === 'classic_3_right' ? (
                                <View
                                    style={{
                                        flexDirection: 'row',
                                        justifyContent: 'space-between',
                                        marginBottom: 18,
                                    }}
                                >
                                    <View style={{ flexDirection: 'column', justifyContent: 'space-between', height: mosaicHeight }}>
                                        <FramedPhoto
                                            src={activeImages[1]}
                                            width={161}
                                            height={stackedSmallHeight}
                                        />
                                        <FramedPhoto
                                            src={activeImages[2]}
                                            width={161}
                                            height={stackedSmallHeight}
                                        />
                                    </View>
                                    <FramedPhoto
                                        src={activeImages[0]}
                                        width={CONTENT_WIDTH - 161 - gap}
                                        height={mosaicHeight}
                                    />
                                </View>
                            ) : (
                                /* Default 3-image ØMF Mosaic: classic_3_left (Main left + 2 stacked right) */
                                <View
                                    style={{
                                        flexDirection: 'row',
                                        justifyContent: 'space-between',
                                        marginBottom: 18,
                                    }}
                                >
                                    <FramedPhoto
                                        src={activeImages[0]}
                                        width={CONTENT_WIDTH - 161 - gap}
                                        height={mosaicHeight}
                                    />
                                    <View style={{ flexDirection: 'column', justifyContent: 'space-between', height: mosaicHeight }}>
                                        <FramedPhoto
                                            src={activeImages[1]}
                                            width={161}
                                            height={stackedSmallHeight}
                                        />
                                        <FramedPhoto
                                            src={activeImages[2]}
                                            width={161}
                                            height={stackedSmallHeight}
                                        />
                                    </View>
                                </View>
                            )}

                            {/* Bottom Two-Column Section: Prose Left + Structured Facts Right */}
                            <View style={styles.columnsRow}>
                                <View style={styles.leftTextCol}>{renderLeftProse()}</View>
                                <View style={styles.rightFactsCol}>{renderFactsBlock()}</View>
                            </View>
                        </>
                    )}
                </View>

                {/* Official ØMF Blue Footer */}
                <View style={styles.footer} fixed>
                    <Text disableHyphenation style={styles.footerText}>
                        Ø.M. FJELD // omfjeld.no
                    </Text>
                </View>
            </Page>
        </Document>
    );
};
