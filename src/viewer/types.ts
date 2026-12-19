export type FitMode = 'custom' | 'width' | 'page' | 'actual';
export type ViewMode = 'continuous' | 'single' | 'two';
export type Sidebar =
  | 'thumbs'
  | 'outline'
  | 'comments'
  | 'attachments'
  | 'layers'
  | 'signatures'
  | null;
export type CommentTool = 'select' | 'highlight' | 'underline' | 'strike' | 'note' | 'ink' | 'textbox';

export type HighlightMark = {
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type Markup = HighlightMark & {
  kind: CommentTool | 'highlight';
  text?: string;
  points?: Array<{ x: number; y: number }>;
};

export type CommentItem = { page: number; subtype: string; contents: string };
export type AttachmentItem = { name: string; size: number; content?: Uint8Array };
export type LayerItem = { id: string; name: string; visible: boolean };
export type SignatureItem = { name: string; page: number | null };
export type FormValue = { name: string; value: string | boolean };
