import type { ToolDef } from './tools';
import { AnnotateTool } from './tool-panels/AnnotateTool';
import { CompressTool } from './tool-panels/CompressTool';
import { CropTool } from './tool-panels/CropTool';
import { ImagesToPdfTool } from './tool-panels/ImagesToPdfTool';
import { MergeTool } from './tool-panels/MergeTool';
import { OfficeToPdfTool } from './tool-panels/OfficeToPdfTool';
import { OrganizeTool } from './tool-panels/OrganizeTool';
import { PageNumbersTool } from './tool-panels/PageNumbersTool';
import { PdfToImagesTool } from './tool-panels/PdfToImagesTool';
import { PdfToOfficeTool } from './tool-panels/PdfToOfficeTool';
import { ProtectTool } from './tool-panels/ProtectTool';
import { RedactTool } from './tool-panels/RedactTool';
import { RemoveAttachmentsTool } from './tool-panels/RemoveAttachmentsTool';
import { RemoveBookmarksTool } from './tool-panels/RemoveBookmarksTool';
import { RotateTool } from './tool-panels/RotateTool';
import { SignTool } from './tool-panels/SignTool';
import { SplitTool } from './tool-panels/SplitTool';
import { StampTool } from './tool-panels/StampTool';
import { UnlockTool } from './tool-panels/UnlockTool';
import { WatermarkTool } from './tool-panels/WatermarkTool';

export function ToolWorkspace({ tool, onBack }: { tool: ToolDef; onBack: () => void }) {
  return (
    <div className="workspace">
      <div className="workspace-header">
        <div>
          <button type="button" className="back-btn" onClick={onBack}>
            ← All tools
          </button>
        </div>
      </div>
      <div className="panel">
        <h2>{tool.name}</h2>
        <p className="desc">{tool.description}</p>
        {tool.status === 'stub' ? <StubBody tool={tool} /> : <ReadyBody tool={tool} />}
      </div>
    </div>
  );
}

function StubBody({ tool }: { tool: ToolDef }) {
  return (
    <div className="stub-note">
      <strong>{tool.name}</strong> is listed for iLovePDF parity but is not implemented yet.
    </div>
  );
}

function ReadyBody({ tool }: { tool: ToolDef }) {
  switch (tool.id) {
    case 'merge':
      return <MergeTool />;
    case 'split':
      return <SplitTool />;
    case 'compress':
      return <CompressTool />;
    case 'rotate':
      return <RotateTool />;
    case 'organize':
      return <OrganizeTool />;
    case 'remove-bookmarks':
      return <RemoveBookmarksTool />;
    case 'remove-attachments':
      return <RemoveAttachmentsTool />;
    case 'pdf-to-images':
      return <PdfToImagesTool />;
    case 'images-to-pdf':
      return <ImagesToPdfTool />;
    case 'protect':
      return <ProtectTool />;
    case 'unlock':
      return <UnlockTool />;
    case 'watermark':
      return <WatermarkTool />;
    case 'page-numbers':
      return <PageNumbersTool />;
    case 'sign':
      return <SignTool />;
    case 'stamp':
      return <StampTool />;
    case 'annotate':
      return <AnnotateTool />;
    case 'crop':
      return <CropTool />;
    case 'redact':
      return <RedactTool />;
    case 'pdf-to-office':
      return <PdfToOfficeTool />;
    case 'office-to-pdf':
      return <OfficeToPdfTool />;
    default:
      return <div className="status err">Unknown tool.</div>;
  }
}
