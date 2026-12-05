/**
 * Visual Notes design system: public components (owner: Agent A; export names and props are the stage 0 contract).
 *   <NoteSectionView noteId section index revealSpoilers? onRevealSpoilers? />
 *   <NoteBlockView block noteId sectionId index revealSpoilers? onRevealSpoilers? width? />
 *   <Paper style? />                      plain | ruled | dotted | grid
 *   <DiagramFigure block seed width />    one diagram with its caption (inline SVG, measured width)
 *   <Md md />                             the markdown subset
 */
export { NoteSectionView, groupRows, type NoteSectionViewProps } from "./NoteSectionView";
export { NoteBlockView, DiagramFigure, DiagramView, SpoilerGate, type NoteBlockViewProps } from "./NoteBlockView";
export { Md, mdNodes, linkKind } from "./Md";
export { Badge, HandUnderline, BulletMark, ToneGlyph } from "./marks";
export { Paper, PAPER_STYLES } from "../Paper";
