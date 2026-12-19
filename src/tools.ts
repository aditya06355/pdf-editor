export type ToolStatus = 'ready' | 'stub';
export type ToolCategory = 'Organize' | 'Convert' | 'Secure' | 'Edit';

export interface ToolDef {
  id: string;
  name: string;
  description: string;
  category: ToolCategory;
  status: ToolStatus;
  accent: string;
}

export const TOOLS: ToolDef[] = [
  {
    id: 'merge',
    name: 'Merge PDF',
    description: 'Combine multiple PDFs into one file',
    category: 'Organize',
    status: 'ready',
    accent: '#2f7a5b',
  },
  {
    id: 'split',
    name: 'Split PDF',
    description: 'Split every page or into multiple page groups',
    category: 'Organize',
    status: 'ready',
    accent: '#348566',
  },
  {
    id: 'compress',
    name: 'Compress PDF',
    description: 'Reduce file size (metadata + object streams)',
    category: 'Organize',
    status: 'ready',
    accent: '#3a9170',
  },
  {
    id: 'rotate',
    name: 'Rotate PDF',
    description: 'Rotate pages by 90°, 180°, or 270°',
    category: 'Organize',
    status: 'ready',
    accent: '#2c6e54',
  },
  {
    id: 'organize',
    name: 'Organize pages',
    description: 'Preview, drag to reorder, or delete pages',
    category: 'Organize',
    status: 'ready',
    accent: '#27634c',
  },
  {
    id: 'remove-bookmarks',
    name: 'Remove bookmarks',
    description: 'Strip the PDF outline/bookmarks',
    category: 'Organize',
    status: 'ready',
    accent: '#245c46',
  },
  {
    id: 'remove-attachments',
    name: 'Remove attachments',
    description: 'Delete files embedded in the PDF',
    category: 'Organize',
    status: 'ready',
    accent: '#1f5440',
  },
  {
    id: 'pdf-to-images',
    name: 'PDF to JPG/PNG',
    description: 'Export each page as an image',
    category: 'Convert',
    status: 'ready',
    accent: '#c4783a',
  },
  {
    id: 'images-to-pdf',
    name: 'JPG/PNG to PDF',
    description: 'Build a PDF from images',
    category: 'Convert',
    status: 'ready',
    accent: '#b86b2e',
  },
  {
    id: 'pdf-to-office',
    name: 'PDF to Word/Excel/PPT',
    description: 'Offline export to DOCX, XLSX, or PPTX (best-effort)',
    category: 'Convert',
    status: 'ready',
    accent: '#a85f28',
  },
  {
    id: 'office-to-pdf',
    name: 'Word/Excel/PPT to PDF',
    description: 'Offline import from DOCX, XLSX, or PPTX (best-effort)',
    category: 'Convert',
    status: 'ready',
    accent: '#9a5522',
  },
  {
    id: 'protect',
    name: 'Protect PDF',
    description: 'Add a password to open the file',
    category: 'Secure',
    status: 'ready',
    accent: '#8b4a5a',
  },
  {
    id: 'unlock',
    name: 'Unlock PDF',
    description: 'Remove password with the known key',
    category: 'Secure',
    status: 'ready',
    accent: '#7a4050',
  },
  {
    id: 'watermark',
    name: 'Watermark',
    description: 'Stamp text across every page',
    category: 'Secure',
    status: 'ready',
    accent: '#6e3a48',
  },
  {
    id: 'page-numbers',
    name: 'Page numbers',
    description: 'Add numbered footers or headers',
    category: 'Secure',
    status: 'ready',
    accent: '#5f3340',
  },
  {
    id: 'sign',
    name: 'Sign PDF',
    description: 'Place an image or typed signature on pages',
    category: 'Edit',
    status: 'ready',
    accent: '#3d6f8b',
  },
  {
    id: 'stamp',
    name: 'Stamp PDF',
    description: 'Apply APPROVED, DRAFT, or custom stamps',
    category: 'Edit',
    status: 'ready',
    accent: '#356482',
  },
  {
    id: 'annotate',
    name: 'Text note',
    description: 'Add a highlighted text annotation',
    category: 'Edit',
    status: 'ready',
    accent: '#2f5974',
  },
  {
    id: 'crop',
    name: 'Crop PDF',
    description: 'Trim margins with CropBox insets',
    category: 'Edit',
    status: 'ready',
    accent: '#3f5f7a',
  },
  {
    id: 'redact',
    name: 'Redact',
    description: 'Black out keywords or regions permanently',
    category: 'Edit',
    status: 'ready',
    accent: '#35526c',
  },
];

export const CATEGORIES: ToolCategory[] = ['Organize', 'Convert', 'Secure', 'Edit'];
