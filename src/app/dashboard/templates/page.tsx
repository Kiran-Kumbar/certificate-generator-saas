"use client";

import { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from "react";
import { cachedFetch } from "@/lib/client-cache";
import {
  FolderKanban,
  Save,
  Type,
  QrCode,
  Sparkles,
  Layers,
  CheckCircle2,
  AlertCircle,
  Copy,
  Trash2,
  Upload,
  RefreshCw,
  Eye,
  RotateCcw,
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Grid,
  Lock,
  Unlock,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Bold,
  Italic,
  Underline,
  Move,
  ChevronLeft,
  ChevronRight,
  Plus,
  Minus,
  Palette,
  Sliders,
  Square,
  Circle,
  Award,
  ShieldCheck,
  FileText,
  X,
  ExternalLink,
  ChevronDown,
  ArrowUp,
  ArrowDown,
  Wand2,
  Scissors,
  Check,
  EyeOff,
  Keyboard,
  Shapes,
  PenTool,
  BringToFront,
  SendToBack,
  ClipboardPaste,
  Magnet,
  Scan,
  MousePointer2,
  PanelLeftClose,
} from "lucide-react";
import {
  CertificateElement,
  CertificateElementType,
  CertificateShapeType,
} from "@/types/template";
import { elementBaseStyle, resolveElementMarkup } from "@/lib/element-markup";
import { formatCertificateDate } from "@/lib/format-date";
import { RichTextView } from "@/components/editor/RichTextView";
import { EditorVariable, RichTextEditor, RichTextEditorHandle } from "@/components/editor/RichTextEditor";
import { ContextMenu } from "@/components/editor/ContextMenu";
import { ShortcutsSheet } from "@/components/editor/ShortcutsSheet";
import {
  type Box as SnapBox,
  type Guide,
  type ResizeHandle,
  clampMove,
  clampResize,
  computeGuides,
  resizeBox,
  snapMove,
  snapResize,
} from "@/components/editor/snapping";
import { Portal } from "@/components/ui/kit";
import { SearchableSelect } from "@/components/ui/searchable-select";

type StudioTabId = "elements" | "lines" | "shapes" | "assets" | "layers";
const STUDIO_TABS: { id: StudioTabId; label: string; Icon: typeof Type }[] = [
  { id: "elements", label: "Fields", Icon: Type },
  { id: "lines", label: "Lines", Icon: Minus },
  { id: "shapes", label: "Elements", Icon: Shapes },
  { id: "assets", label: "Uploads", Icon: PenTool },
  { id: "layers", label: "Layers", Icon: Layers },
];
const clampZoom = (z: number) => Math.min(4, Math.max(0.1, z));

interface Template {
  _id: string;
  name: string;
  backgroundUrl: string;
  elements: CertificateElement[];
  width: number;
  height: number;
  kind?: "certificate" | "offer_letter";
}

interface Asset {
  _id: string;
  name: string;
  type: string;
  url: string;
}

// Variables offered in the text editor. Any other Excel column can be added as a custom key.
const TEMPLATE_VARIABLES: EditorVariable[] = [
  { key: "student_name", label: "Student Name" },
  { key: "student_name_plain", label: "Name (no Mr./Ms.)" },
  { key: "reg_no", label: "Register No" },
  { key: "college_name", label: "College / School" },
  { key: "dept", label: "Department" },
  { key: "domain", label: "Domain / Project" },
  { key: "course", label: "Course" },
  { key: "start_date", label: "Start Date" },
  { key: "end_date", label: "End Date" },
  { key: "duration", label: "Duration" },
  { key: "certificate_number", label: "Certificate No" },
  { key: "issue_date", label: "Issue Date" },
];

function isSerifFamily(fontFamily: string | undefined): boolean {
  const family = (fontFamily || "").toLowerCase();
  return /times|serif|georgia|playfair|garamond|tinos/.test(family) && !family.includes("sans");
}

/** Shrinks text (like the PDF engine's smart-fit) until it fits inside its box. */
function FitText({
  fontSize,
  minFontSize,
  enabled,
  children,
  style,
}: {
  fontSize: number;
  minFontSize: number;
  enabled: boolean;
  children: React.ReactNode;
  style?: React.CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    let size = fontSize;
    node.style.fontSize = `${size}px`;
    if (!enabled) return;
    const box = node.parentElement;
    if (!box) return;
    let guard = 0;
    while (node.scrollHeight > box.clientHeight + 1 && size > minFontSize && guard < 60) {
      size = Math.max(minFontSize, size - 0.5);
      node.style.fontSize = `${size}px`;
      guard++;
    }
  });
  return (
    <div ref={ref} className="w-full pointer-events-none" style={style}>
      {children}
    </div>
  );
}

// 5 Realistic Student Profiles for Testing Name Lengths & Layouts
const SAMPLE_STUDENTS = [
  {
    student_name: "Rahul Sharma",
    college_name: "KLS Gogte Institute of Technology",
    dept: "Computer Science & Engineering",
    reg_no: "2GI22CS045",
    domain: "IoT + React Full Stack Web Architecture",
    course: "Advanced Full Stack Internship",
    start_date: "01-Jan-2026",
    end_date: "02-Feb-2026",
    certificate_number: "SM-2026-00045",
  },
  {
    student_name: "Siddharth Raghavendra Prakash Kulkarni",
    college_name: "Visvesvaraya Technological University",
    dept: "Information Science & Engineering",
    reg_no: "2GI22IS089",
    domain: "AI-Powered Distributed Microservices & Cloud Architecture",
    course: "Cloud & AI Engineering",
    start_date: "15-Jan-2026",
    end_date: "15-Jun-2026",
    certificate_number: "SM-2026-00046",
  },
  {
    student_name: "Ashok Kumar",
    college_name: "BMS College of Engineering",
    dept: "AI & Machine Learning",
    reg_no: "1BM22AI012",
    domain: "Deep Learning & Neural Solutions",
    course: "Applied AI Internship",
    start_date: "01-Feb-2026",
    end_date: "01-May-2026",
    certificate_number: "SM-2026-00047",
  },
  {
    student_name: "Ruchita Lavar",
    college_name: "Jain College of Engineering & Technology",
    dept: "Computer Science & Engineering",
    reg_no: "2GI22CS001",
    domain: "Cloud Native SaaS Development",
    course: "Enterprise SaaS Engineering",
    start_date: "25-May-2026",
    end_date: "14-Aug-2026",
    certificate_number: "SM-2026-00048",
  },
  {
    student_name: "Pooja Kulkarni",
    college_name: "RV College of Engineering",
    dept: "Electronics & Communication",
    reg_no: "1RV22EC045",
    domain: "Embedded Systems & Edge Computing",
    course: "Hardware & IoT Systems",
    start_date: "10-Jan-2026",
    end_date: "10-Apr-2026",
    certificate_number: "SM-2026-00049",
  },
];

const PRESET_SOFTMUSK_ELEMENTS: CertificateElement[] = [
  {
    id: "el_student_name",
    type: "variable",
    variableKey: "student_name",
    content: "Mr./ Ms. Rahul Sharma",
    position: { x: 105, y: 280, width: 385, height: 42 },
    style: {
      fontSize: 26,
      fontFamily: "Times-Roman",
      fontWeight: 700,
      textAlign: "center",
      color: "#03046e",
    },
    smartFit: {
      enabled: true,
      maxLines: 1,
      minFontSize: 16,
      wordWrap: false,
    },
  },
  {
    id: "el_para_1",
    type: "text",
    content:
      "A student of {{college_name}}, {{dept}} has successfully completed his/her internship from {{start_date}} to {{end_date}} at \u201cSoftmusk Info Pvt. Ltd Belagavi, Karnataka.\u201d",
    position: { x: 45, y: 350, width: 505, height: 62 },
    style: {
      fontSize: 13,
      fontFamily: "Times-Roman",
      fontWeight: 400,
      textAlign: "center",
      color: "#1e293b",
      lineHeight: 1.45,
    },
    smartFit: {
      enabled: true,
      maxLines: 3,
      minFontSize: 10,
      wordWrap: true,
    },
  },
  {
    id: "el_para_2",
    type: "text",
    content:
      "Was able to successfully participate in and accomplish all the tasks required for the project entitled \u201c{{domain}}\u201d through which he/she was able to showcase his/her great work and team player skills.",
    position: { x: 45, y: 418, width: 505, height: 55 },
    style: {
      fontSize: 13,
      fontFamily: "Times-Roman",
      fontWeight: 400,
      textAlign: "center",
      color: "#1e293b",
      lineHeight: 1.45,
    },
    smartFit: {
      enabled: true,
      maxLines: 3,
      minFontSize: 10,
      wordWrap: true,
    },
  },
  {
    id: "el_para_3",
    type: "text",
    content:
      "We at Softmusk Info Pvt. Ltd have thoroughly enjoyed having him/her as an intern and we wish him/her all the best in his/her future endeavors.",
    position: { x: 45, y: 478, width: 505, height: 45 },
    style: {
      fontSize: 13,
      fontFamily: "Times-Roman",
      fontWeight: 400,
      textAlign: "center",
      color: "#1e293b",
      lineHeight: 1.45,
    },
    smartFit: {
      enabled: true,
      maxLines: 2,
      minFontSize: 10,
      wordWrap: true,
    },
  },
  {
    id: "el_qr_token",
    type: "qr",
    position: { x: 468, y: 525, width: 72, height: 72 },
  },
  {
    id: "el_qr_label",
    type: "text",
    content: "Scan the QR code to verify this certificate",
    position: { x: 430, y: 600, width: 148, height: 22 },
    style: {
      fontSize: 7.5,
      fontFamily: "Helvetica",
      fontWeight: 400,
      textAlign: "center",
      color: "#475569",
    },
    smartFit: {
      enabled: true,
      maxLines: 2,
      minFontSize: 6,
      wordWrap: true,
    },
  },
];

const CURATED_COLORS = [
  { name: "Softmusk Blue", value: "#002b66" },
  { name: "Luxury Gold", value: "#c59b27" },
  { name: "Dark Navy", value: "#0f172a" },
  { name: "Slate Gray", value: "#475569" },
  { name: "Deep Crimson", value: "#8b0000" },
  { name: "Royal Emerald", value: "#065f46" },
  { name: "Pure Black", value: "#000000" },
  { name: "Pure White", value: "#ffffff" },
];

const FONT_FAMILIES = [
  { label: "Times New Roman (Classic Serif)", value: "Times-Roman" },
  { label: "Helvetica (Clean Modern)", value: "Helvetica" },
  { label: "Georgia (Editorial Serif)", value: "Georgia" },
  { label: "Playfair (Luxury Display)", value: "Playfair" },
  { label: "Montserrat (Geometric Sans)", value: "Montserrat" },
  { label: "Courier (Monospace / Code)", value: "Courier" },
  { label: "Great Vibes (Script / Signature)", value: "Great Vibes" },
];

/** Font list for the picker; keeps a template's custom font selectable even if it isn't a preset. */
function fontOptionsFor(current: string) {
  const opts = FONT_FAMILIES.map((f) => ({ value: f.value, label: f.label }));
  if (current && !opts.some((o) => o.value === current)) opts.unshift({ value: current, label: `${current} (template font)` });
  return opts;
}

export default function TemplateEditorPage() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [activeTemplate, setActiveTemplate] = useState<Template | null>(null);

  // Editor Core State
  const [name, setName] = useState("");
  const [bgFile, setBgFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [renderingPdf, setRenderingPdf] = useState(false);
  const [elements, setElements] = useState<CertificateElement[]>([]);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [newKind, setNewKind] = useState<"certificate" | "offer_letter">("certificate");

  // Studio Interactive Canvas State
  const [zoomSetting, setZoomSetting] = useState<"fit" | number>("fit");
  const [viewportSize, setViewportSize] = useState({ w: 0, h: 0 });
  const viewportRef = useRef<HTMLDivElement>(null);
  const [panelOpen, setPanelOpen] = useState(true);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number } | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [clipboard, setClipboard] = useState<CertificateElement | null>(null);
  const movedRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const [showGrid, setShowGrid] = useState(false);
  const [snapToCenter, setSnapToCenter] = useState(true);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [previewMode, setPreviewMode] = useState(false);
  const [sampleStudentIdx, setSampleStudentIdx] = useState(0);

  // Drag & Resize Engine State
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [resizeHandle, setResizeHandle] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [resizeInitBox, setResizeInitBox] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
    mouseX: number;
    mouseY: number;
  }>({ x: 0, y: 0, width: 0, height: 0, mouseX: 0, mouseY: 0 });

  // Undo / Redo History Stack
  const [history, setHistory] = useState<CertificateElement[][]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);

  // Left Sidebar Tab
  const [activeSidebarTab, setActiveSidebarTab] = useState<
    "elements" | "lines" | "shapes" | "assets" | "layers"
  >("elements");

  // Template Dimensions
  const [tmplWidth, setTmplWidth] = useState<number>(595.28);
  const [tmplHeight, setTmplHeight] = useState<number>(841.89);

  const canvasRef = useRef<HTMLDivElement>(null);

  // Zoom: "fit" follows the visible stage, numbers are explicit levels
  const isPortrait = tmplWidth < tmplHeight;
  const fitZoom =
    viewportSize.w > 0
      ? clampZoom(Math.min((viewportSize.w - 112) / tmplWidth, (viewportSize.h - 184) / tmplHeight))
      : 1;
  const zoom = zoomSetting === "fit" ? fitZoom : zoomSetting;
  const setZoom = (z: number) => setZoomSetting(clampZoom(z));

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const historyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Text editor in the properties panel: top toolbar B / I / U / colour act on its selected words
  const richEditorRef = useRef<RichTextEditorHandle>(null);
  const colorTargetsSelection = useRef(false);
  const selectedEl = elements.find((el) => el.id === selectedElementId);

  // Push to undo stack
  const pushHistory = useCallback(
    (newElements: CertificateElement[]) => {
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIndex + 1);
        return [...sliced, newElements].slice(-30); // keep last 30
      });
      setHistoryIndex((prev) => Math.min(prev + 1, 29));
    },
    [historyIndex]
  );

  const handleUndo = () => {
    if (historyTimer.current) {
      // Uncommitted edits (typing burst): undo goes back to the last saved step
      clearTimeout(historyTimer.current);
      historyTimer.current = null;
      setElements(history[historyIndex]);
      showToast("Undo applied");
      return;
    }
    if (historyIndex > 0) {
      const newIdx = historyIndex - 1;
      setHistoryIndex(newIdx);
      setElements(history[newIdx]);
      showToast("Undo applied");
    }
  };

  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      const newIdx = historyIndex + 1;
      setHistoryIndex(newIdx);
      setElements(history[newIdx]);
      showToast("Redo applied");
    }
  };

  // Helper to load PDF.js from CDN on demand
  const renderPdfToImage = async (file: File): Promise<{ dataUrl: string; width: number; height: number }> => {
    return new Promise((resolve, reject) => {
      const runRender = async () => {
        try {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const pdfjsLib = (window as any).pdfjsLib;
          if (!pdfjsLib) throw new Error("PDF renderer library not loaded");
          pdfjsLib.GlobalWorkerOptions.workerSrc =
            "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

          const arrayBuf = await file.arrayBuffer();
          const loadingTask = pdfjsLib.getDocument({ data: arrayBuf });
          const pdf = await loadingTask.promise;
          const page = await pdf.getPage(1);
          const viewport = page.getViewport({ scale: 2.0 });

          const canvas = document.createElement("canvas");
          const context = canvas.getContext("2d");
          canvas.width = viewport.width;
          canvas.height = viewport.height;

          await page.render({ canvasContext: context, viewport }).promise;
          const dataUrl = canvas.toDataURL("image/png");
          resolve({ dataUrl, width: page.view[2], height: page.view[3] });
        } catch (e) {
          reject(e);
        }
      };

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if ((window as any).pdfjsLib) {
        runRender();
      } else {
        const script = document.createElement("script");
        script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
        script.onload = () => runRender();
        script.onerror = () => reject(new Error("Failed to load PDF.js"));
        document.head.appendChild(script);
      }
    });
  };

  const handleFileSelect = async (file: File) => {
    setBgFile(file);
    if (file.type === "application/pdf" || file.name.endsWith(".pdf")) {
      setRenderingPdf(true);
      try {
        const { dataUrl, width, height } = await renderPdfToImage(file);
        setPreviewUrl(dataUrl);
        setTmplWidth(width);
        setTmplHeight(height);
        showToast(`Rendered PDF: ${Math.round(width)} × ${Math.round(height)} pt`);
      } catch (err) {
        console.warn("PDF.js render failed, falling back:", err);
        const reader = new FileReader();
        reader.onload = (e) => setPreviewUrl(e.target?.result as string);
        reader.readAsDataURL(file);
        setTmplWidth(595.28);
        setTmplHeight(841.89);
      } finally {
        setRenderingPdf(false);
      }
    } else {
      const reader = new FileReader();
      reader.onload = (e) => {
        const url = e.target?.result as string;
        setPreviewUrl(url);
        const img = new Image();
        img.onload = () => {
          setTmplWidth(img.naturalWidth);
          setTmplHeight(img.naturalHeight);
          showToast(`Image loaded: ${img.naturalWidth} × ${img.naturalHeight} px`);
        };
        img.src = url;
      };
      reader.readAsDataURL(file);
    }
  };

  const fetchData = async () => {
    try {
      // Assets load alongside but never hold up the designs.
      cachedFetch("/api/assets")
        .then((r) => r.json())
        .then((d) => {
          if (d.assets) setAssets(d.assets);
        })
        .catch((e) => console.error(e));
      const tmplData = await (await cachedFetch("/api/templates")).json();

      if (tmplData.templates) {
        setTemplates(tmplData.templates);
        if (typeof window !== "undefined") {
          const urlParams = new URLSearchParams(window.location.search);
          const requestedId = urlParams.get("id") || urlParams.get("templateId");
          const target = requestedId
            ? tmplData.templates.find((t: Template) => t._id === requestedId)
            : null;
          if (target) {
            loadTemplateIntoEditor(target);
          } else if (tmplData.templates.length > 0 && !activeTemplate) {
            loadTemplateIntoEditor(tmplData.templates[0]);
          }
        } else if (tmplData.templates.length > 0 && !activeTemplate) {
          loadTemplateIntoEditor(tmplData.templates[0]);
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadTemplateIntoEditor = (tmpl: Template) => {
    setZoomSetting("fit");
    setActiveTemplate(tmpl);
    setName(tmpl.name);
    const initialEls = tmpl.elements || [];
    setElements(initialEls);
    setHistory([initialEls]);
    setHistoryIndex(0);
    setTmplWidth(tmpl.width || 595.28);
    setTmplHeight(tmpl.height || 841.89);
    setPreviewUrl("");
    setBgFile(null);
    setSelectedElementId(null);
  };

  const handleSaveExistingTemplate = async () => {
    if (!activeTemplate) return;
    setSaving(true);
    setError("");

    try {
      const res = await fetch("/api/templates", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: activeTemplate._id,
          name: name || activeTemplate.name,
          elements,
          width: tmplWidth,
          height: tmplHeight,
          backgroundUrl: previewUrl || activeTemplate.backgroundUrl,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to save template");
      }

      setActiveTemplate(data.template);
      await fetchData();
      showToast("Template elements and layout saved successfully!");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error saving template");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateNewTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name) {
      setError("Please enter a Template Title.");
      return;
    }
    if (!bgFile && !previewUrl) {
      setError("Please select a Background PDF or Image file.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const formData = new FormData();
      if (bgFile) formData.append("file", bgFile);
      formData.append("name", name);
      formData.append("elements", JSON.stringify(elements));
      formData.append("width", String(tmplWidth));
      formData.append("height", String(tmplHeight));
      formData.append("kind", newKind);
      if (previewUrl) formData.append("previewUrl", previewUrl);

      const res = await fetch("/api/templates", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to create template");
      }

      setBgFile(null);
      setActiveTemplate(data.template);
      setShowUploadModal(false);
      await fetchData();
      showToast(newKind === "offer_letter" ? "Offer letter template created" : "Certificate template created");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error creating template");
    } finally {
      setSaving(false);
    }
  };

  // 1-Click Auto Arrange Certificate
  const applyAutoArrange = () => {
    setElements(PRESET_SOFTMUSK_ELEMENTS);
    pushHistory(PRESET_SOFTMUSK_ELEMENTS);
    setSelectedElementId("el_student_name");
    showToast("Certificate elements automatically arranged & aligned!");
  };

  // Add Element with Undo Support
  const addElement = (
    type: CertificateElementType,
    variableKey?: string,
    cloudinaryUrl?: string,
    customText?: string,
    shapeType?: CertificateShapeType
  ) => {
    const isPortrait = tmplWidth < tmplHeight;
    let defaultWidth = isPortrait ? 460 : 550;
    let defaultHeight = 45;

    if (type === "line") {
      defaultWidth = isPortrait ? 420 : 500;
      defaultHeight = 12;
    } else if (type === "shape" || type === "badge") {
      defaultWidth = shapeType === "circle" || shapeType === "seal" ? 90 : 180;
      defaultHeight = shapeType === "circle" || shapeType === "seal" ? 90 : 60;
    } else if (type === "qr") {
      defaultWidth = 90;
      defaultHeight = 90;
    }

    const newEl: CertificateElement = {
      id: "el_" + Date.now(),
      type,
      variableKey: variableKey || (type === "variable" ? "student_name" : undefined),
      content: customText || (type === "text" ? "Sample Certificate Text" : undefined),
      cloudinaryUrl,
      position: {
        x: Math.round((tmplWidth - defaultWidth) / 2),
        y: Math.round(tmplHeight / 2) - Math.round(defaultHeight / 2),
        width: defaultWidth,
        height: defaultHeight,
      },
      style: {
        fontSize: type === "variable" ? 22 : 14,
        fontFamily: type === "variable" ? "Times-Roman" : "Helvetica",
        fontWeight: type === "variable" ? 700 : 400,
        fontStyle: "normal",
        textDecoration: "none",
        textAlign: "center",
        color: type === "variable" ? "#002b66" : (type === "line" ? "#c59b27" : "#1e293b"),
        borderColor: "#c59b27",
        borderWidth: type === "line" ? 2 : 1,
        shapeType: shapeType || (type === "line" ? "gold-divider" : undefined),
      },
      smartFit: {
        enabled: true,
        maxLines: type === "text" ? 3 : 1,
        minFontSize: 10,
        wordWrap: true,
      },
    };

    const updated = [...elements, newEl];
    setElements(updated);
    pushHistory(updated);
    setSelectedElementId(newEl.id);
    showToast(`Added ${type} element`);
  };

  // Property edits are grouped into one undo step after a short pause in typing / nudging
  const updateElementById = (id: string, updates: Partial<CertificateElement>) => {
    const next = elements.map((el) => (el.id === id ? { ...el, ...updates } : el));
    setElements(next);
    if (historyTimer.current) clearTimeout(historyTimer.current);
    historyTimer.current = setTimeout(() => {
      historyTimer.current = null;
      pushHistory(next);
    }, 600);
  };

  const updateSelectedElement = (updates: Partial<CertificateElement>) => {
    if (!selectedElementId) return;
    updateElementById(selectedElementId, updates);
  };

  const duplicateSelectedElement = () => {
    if (!selectedEl) return;
    const clone: CertificateElement = {
      ...selectedEl,
      id: "el_" + Date.now(),
      position: {
        ...selectedEl.position,
        x: Math.min(tmplWidth - selectedEl.position.width, selectedEl.position.x + 15),
        y: Math.min(tmplHeight - selectedEl.position.height, selectedEl.position.y + 15),
      },
    };
    const updated = [...elements, clone];
    setElements(updated);
    pushHistory(updated);
    setSelectedElementId(clone.id);
    showToast("Element duplicated");
  };

  const deleteSelectedElement = () => {
    if (!selectedElementId) return;
    const updated = elements.filter((el) => el.id !== selectedElementId);
    setElements(updated);
    pushHistory(updated);
    setSelectedElementId(null);
    showToast("Element removed");
  };

  // Alignment Helpers
  const alignSelectedCenterHorizontal = () => {
    if (!selectedEl) return;
    const newX = Math.round((tmplWidth - selectedEl.position.width) / 2);
    updateSelectedElement({
      position: { ...selectedEl.position, x: newX },
    });
    showToast("Aligned to horizontal center");
  };

  const alignSelectedCenterVertical = () => {
    if (!selectedEl) return;
    const newY = Math.round((tmplHeight - selectedEl.position.height) / 2);
    updateSelectedElement({
      position: { ...selectedEl.position, y: newY },
    });
    showToast("Aligned to vertical center");
  };

  // Layer Ordering
  const bringElementForward = () => {
    if (!selectedElementId) return;
    const idx = elements.findIndex((el) => el.id === selectedElementId);
    if (idx < elements.length - 1) {
      const copy = [...elements];
      const temp = copy[idx];
      copy[idx] = copy[idx + 1];
      copy[idx + 1] = temp;
      setElements(copy);
      pushHistory(copy);
    }
  };

  const sendElementBackward = () => {
    if (!selectedElementId) return;
    const idx = elements.findIndex((el) => el.id === selectedElementId);
    if (idx > 0) {
      const copy = [...elements];
      const temp = copy[idx];
      copy[idx] = copy[idx - 1];
      copy[idx - 1] = temp;
      setElements(copy);
      pushHistory(copy);
    }
  };

  const toggleElementLock = () => {
    if (!selectedEl) return;
    updateSelectedElement({ locked: !selectedEl.locked });
    showToast(selectedEl.locked ? "Element unlocked" : "Element locked");
  };

  const toggleElementHide = () => {
    if (!selectedEl) return;
    updateSelectedElement({ hidden: !selectedEl.hidden });
    showToast(selectedEl.hidden ? "Element visible" : "Element hidden");
  };

  const bringElementToFront = () => {
    if (!selectedElementId) return;
    const idx = elements.findIndex((el) => el.id === selectedElementId);
    if (idx < 0 || idx === elements.length - 1) return;
    const copy = [...elements];
    const [item] = copy.splice(idx, 1);
    copy.push(item);
    setElements(copy);
    pushHistory(copy);
  };

  const sendElementToBack = () => {
    if (!selectedElementId) return;
    const idx = elements.findIndex((el) => el.id === selectedElementId);
    if (idx <= 0) return;
    const copy = [...elements];
    const [item] = copy.splice(idx, 1);
    copy.unshift(item);
    setElements(copy);
    pushHistory(copy);
  };

  const copySelectedElement = () => {
    if (!selectedEl) return;
    setClipboard(structuredClone(selectedEl));
    showToast("Copied");
  };

  const cutSelectedElement = () => {
    if (!selectedEl) return;
    setClipboard(structuredClone(selectedEl));
    deleteSelectedElement();
  };

  const pasteElement = () => {
    if (!clipboard) return;
    const base = structuredClone(clipboard);
    const clone: CertificateElement = {
      ...base,
      id: "el_" + Date.now(),
      locked: false,
      position: {
        ...base.position,
        x: Math.max(0, Math.min(tmplWidth - base.position.width, base.position.x + 15)),
        y: Math.max(0, Math.min(tmplHeight - base.position.height, base.position.y + 15)),
      },
    };
    const updated = [...elements, clone];
    setElements(updated);
    pushHistory(updated);
    setSelectedElementId(clone.id);
    setClipboard(clone); // repeated pastes cascade
    showToast("Pasted");
  };

  const cycleSelection = (dir: 1 | -1) => {
    const list = elements.filter((el) => !el.hidden);
    if (!list.length) return;
    const i = list.findIndex((el) => el.id === selectedElementId);
    const next = i < 0 ? (dir === 1 ? 0 : list.length - 1) : (i + dir + list.length) % list.length;
    setSelectedElementId(list[next].id);
  };

  const openStudioTab = (id: StudioTabId) => {
    if (panelOpen && activeSidebarTab === id) {
      setPanelOpen(false);
    } else {
      setActiveSidebarTab(id);
      setPanelOpen(true);
    }
  };

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement as HTMLElement | null;
      const isInput =
        active?.tagName === "INPUT" ||
        active?.tagName === "TEXTAREA" ||
        active?.tagName === "SELECT" ||
        !!active?.isContentEditable;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        handleSaveExistingTemplate();
        return;
      }
      // Inside text fields keep the browser's own copy / paste shortcuts
      if (isInput && !active?.isContentEditable) return;
      if (active?.isContentEditable) {
        const k = e.key.toLowerCase();
        if ((e.ctrlKey || e.metaKey) && (k === "z" || k === "y")) {
          e.preventDefault();
          if (k === "y" || e.shiftKey) handleRedo();
          else handleUndo();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "s") {
        e.preventDefault();
        handleSaveExistingTemplate();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
        e.preventDefault();
        duplicateSelectedElement();
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && key === "c" && selectedEl) {
        e.preventDefault();
        copySelectedElement();
        return;
      }
      if (mod && key === "x" && selectedEl) {
        e.preventDefault();
        cutSelectedElement();
        return;
      }
      if (mod && key === "v" && clipboard) {
        e.preventDefault();
        pasteElement();
        return;
      }
      if (mod && (e.code === "BracketRight" || e.key === "]" || e.key === "}")) {
        e.preventDefault();
        if (e.shiftKey) bringElementToFront();
        else bringElementForward();
        return;
      }
      if (mod && (e.code === "BracketLeft" || e.key === "[" || e.key === "{")) {
        e.preventDefault();
        if (e.shiftKey) sendElementToBack();
        else sendElementBackward();
        return;
      }
      if (mod && e.shiftKey && key === "l") {
        e.preventDefault();
        toggleElementLock();
        return;
      }
      if (mod && (e.key === "=" || e.key === "+")) {
        e.preventDefault();
        setZoom(zoom * 1.2);
        return;
      }
      if (mod && (e.key === "-" || e.key === "_")) {
        e.preventDefault();
        setZoom(zoom / 1.2);
        return;
      }
      if (mod && e.key === "0") {
        e.preventDefault();
        setZoomSetting("fit");
        return;
      }
      if (mod && e.key === "1") {
        e.preventDefault();
        setZoom(1);
        return;
      }
      if (!mod && e.key === "?") {
        e.preventDefault();
        setShowShortcuts(true);
        return;
      }
      if (e.key === "Tab" && !mod && (!active || active === document.body) && elements.length > 0) {
        e.preventDefault();
        cycleSelection(e.shiftKey ? -1 : 1);
        return;
      }
      if (e.key === "Escape" && selectedEl) {
        setSelectedElementId(null);
        return;
      }

      if (!isInput && selectedEl && !selectedEl.locked) {
        const step = e.shiftKey ? 10 : 1;
        if (e.key === "ArrowUp") {
          e.preventDefault();
          updateSelectedElement({
            position: { ...selectedEl.position, y: Math.max(0, selectedEl.position.y - step) },
          });
        } else if (e.key === "ArrowDown") {
          e.preventDefault();
          updateSelectedElement({
            position: {
              ...selectedEl.position,
              y: Math.min(tmplHeight - selectedEl.position.height, selectedEl.position.y + step),
            },
          });
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          updateSelectedElement({
            position: { ...selectedEl.position, x: Math.max(0, selectedEl.position.x - step) },
          });
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          updateSelectedElement({
            position: {
              ...selectedEl.position,
              x: Math.min(tmplWidth - selectedEl.position.width, selectedEl.position.x + step),
            },
          });
        } else if (e.key === "Delete" || e.key === "Backspace") {
          e.preventDefault();
          deleteSelectedElement();
        } else if (e.key === "Escape") {
          setSelectedElementId(null);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  // Proportional Display Calculation
  const canvasWidth = Math.round(tmplWidth * zoom);
  const canvasHeight = Math.round(canvasWidth * (tmplHeight / tmplWidth));
  const scale = canvasWidth / tmplWidth;
  const invScale = tmplWidth / canvasWidth;

  // Track the visible stage size (drives "Fit" zoom)
  useEffect(() => {
    const node = viewportRef.current;
    if (!node) return;
    const ro = new ResizeObserver(([entry]) => {
      const r = entry.contentRect;
      setViewportSize({ w: r.width, h: r.height });
    });
    ro.observe(node);
    return () => ro.disconnect();
  }, []);

  // Ctrl / Cmd + wheel (and trackpad pinch) zooms the canvas
  const zoomRef = useRef(zoom);
  useEffect(() => {
    zoomRef.current = zoom;
  });
  useEffect(() => {
    const node = viewportRef.current;
    if (!node) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      setZoomSetting(clampZoom(zoomRef.current * Math.exp(-e.deltaY * 0.0015)));
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, []);

  const snapTargetsFor = (id: string): SnapBox[] =>
    elements.filter((o) => o.id !== id && !o.hidden).map((o) => o.position);

  const endPointerGesture = () => {
    if ((isDragging || isResizing) && movedRef.current) {
      if (historyTimer.current) {
        clearTimeout(historyTimer.current);
        historyTimer.current = null;
      }
      pushHistory(elements);
    }
    movedRef.current = false;
    setIsDragging(false);
    setIsResizing(false);
    setResizeHandle(null);
    setGuides([]);
  };

  const currentBgUrl = previewUrl || activeTemplate?.backgroundUrl;
  const currentStudent = SAMPLE_STUDENTS[sampleStudentIdx];
  const previewData = useMemo<Record<string, unknown>>(
    () => ({
      ...SAMPLE_STUDENTS[sampleStudentIdx],
      duration: "4 months",
      issue_date: formatCertificateDate(new Date().toISOString().slice(0, 10)),
    }),
    [sampleStudentIdx]
  );

  return (
    <div className="studio-root -m-4 sm:-m-6 md:-m-8 flex h-[calc(100dvh-3.5rem)] md:h-[calc(100dvh-3.5rem-18px)] min-h-[560px] flex-col overflow-hidden">
      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-6 right-6 bg-slate-900 border border-slate-700 text-white px-4 py-2.5 rounded-xl shadow-2xl text-xs font-semibold z-50 flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 size={15} className="text-emerald-400" />
          {toast}
        </div>
      )}

      {/* Top Application Header Bar */}
      <div className="relative z-30 flex h-14 shrink-0 items-center justify-between gap-3 overflow-x-auto border-b border-slate-200/70 bg-white/85 px-3 backdrop-blur-xl sm:px-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex items-center gap-2">
            <h1 className="flex shrink-0 items-center gap-2 text-[15px] font-semibold tracking-tight text-slate-900">
              <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-gradient-to-br from-sky-500 via-indigo-500 to-violet-500 text-white shadow-[0_8px_20px_-8px_rgb(99_102_241/0.7)]">
                <Sparkles size={15} />
              </span>
              <span className="hidden md:inline">Design Studio</span>
            </h1>
            <span
              className={`hidden 2xl:inline-flex text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full ${
                isPortrait
                  ? "bg-sky-50 text-sky-700 border border-sky-200"
                  : "bg-emerald-50 text-emerald-700 border border-emerald-200"
              }`}
            >
              {isPortrait ? "Portrait A4" : "Landscape A4"} ({Math.round(tmplWidth)} × {Math.round(tmplHeight)} pt)
            </span>
          </div>

          <div className="h-5 w-px bg-slate-200 hidden sm:block" />

          {/* Template Switcher */}
          <SearchableSelect
            size="sm"
            searchable
            aria-label="Open template"
            value={activeTemplate?._id || ""}
            onChange={(v) => {
              const found = templates.find((t) => t._id === v);
              if (found) loadTemplateIntoEditor(found);
            }}
            placeholder="Choose a template"
            searchPlaceholder="Search templates…"
            className="w-44 xl:w-56"
            options={templates.map((t) => ({
              value: t._id,
              label: t.name,
              group: t.kind === "offer_letter" ? "Offer letters" : "Certificates",
            }))}
          />

          {/* Template Name Input */}
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Template Title..."
            className="text-xs font-semibold text-slate-800 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-sky-500 focus:outline-none px-1 py-0.5 w-40 xl:w-56 min-w-0"
          />
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {/* Undo / Redo */}
          <div className="flex items-center bg-slate-50 border border-slate-200 rounded-lg p-0.5 shadow-2xs">
            <button
              onClick={handleUndo}
              disabled={historyIndex <= 0}
              title="Undo (Ctrl+Z)"
              className="p-1.5 text-slate-600 hover:text-slate-900 disabled:opacity-30 rounded hover:bg-slate-200/60 transition-colors"
            >
              <Undo2 size={14} />
            </button>
            <button
              onClick={handleRedo}
              disabled={historyIndex >= history.length - 1}
              title="Redo (Ctrl+Y)"
              className="p-1.5 text-slate-600 hover:text-slate-900 disabled:opacity-30 rounded hover:bg-slate-200/60 transition-colors"
            >
              <Redo2 size={14} />
            </button>
          </div>

          {/* Auto Arrange 1-Click Button */}
          <button
            onClick={applyAutoArrange}
            title="Auto-arrange certificate fields to official standard layout"
            className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/90 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 shadow-2xs"
          >
            <Wand2 size={13} className="text-amber-600" />
            <span className="hidden xl:inline">Auto Layout</span>
          </button>

          {/* Preview Mode with Student Switcher */}
          <div className="flex items-center bg-slate-50 border border-slate-200 rounded-lg p-0.5 shadow-2xs">
            <button
              onClick={() => setPreviewMode(!previewMode)}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all flex items-center gap-1.5 ${
                previewMode
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "text-slate-700 hover:bg-slate-200/60"
              }`}
            >
              <Eye size={13} />
              <span>{previewMode ? "Preview Mode" : "Design Mode"}</span>
            </button>
            {previewMode && (
              <div className="flex items-center pl-1 border-l border-slate-200 gap-0.5">
                <button
                  onClick={() =>
                    setSampleStudentIdx((prev) =>
                      prev > 0 ? prev - 1 : SAMPLE_STUDENTS.length - 1
                    )
                  }
                  title="Previous Student"
                  className="p-1 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-200"
                >
                  <ChevronLeft size={13} />
                </button>
                <span className="text-[11px] font-mono px-1 font-semibold text-slate-800 truncate max-w-[110px]">
                  {currentStudent.student_name.split(" ")[0]}
                </span>
                <button
                  onClick={() =>
                    setSampleStudentIdx((prev) =>
                      prev < SAMPLE_STUDENTS.length - 1 ? prev + 1 : 0
                    )
                  }
                  title="Next Student"
                  className="p-1 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-200"
                >
                  <ChevronRight size={13} />
                </button>
              </div>
            )}
          </div>

          <button
            onClick={() => setShowUploadModal(true)}
            className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 shadow-2xs"
          >
            <Upload size={13} className="text-sky-600" />
            <span className="hidden 2xl:inline">Upload Background</span>
          </button>

          <button
            onClick={() => setShowShortcuts(true)}
            title="Keyboard shortcuts (?)"
            aria-label="Keyboard shortcuts"
            className="hidden h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 shadow-2xs transition-colors hover:text-slate-900 sm:inline-flex"
          >
            <Keyboard size={15} />
          </button>

          {activeTemplate && (
            <button
              onClick={handleSaveExistingTemplate}
              disabled={saving}
              className="bg-sky-600 hover:bg-sky-500 text-white px-4 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 shadow-sm shadow-sky-600/20 disabled:opacity-50"
            >
              <Save size={14} />
              <span>{saving ? "Saving..." : "Save Template"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Studio body: tool rail · flyout · canvas · inspector */}
      <div className="relative flex min-h-0 flex-1">
        {/* Tool rail */}
        <nav
          aria-label="Design tools"
          className="z-30 flex w-[68px] shrink-0 flex-col items-center gap-1 overflow-y-auto border-r border-slate-200/70 bg-white/85 py-3 backdrop-blur-xl"
        >
          {STUDIO_TABS.map(({ id, label, Icon }) => {
            const active = panelOpen && activeSidebarTab === id;
            return (
              <button
                key={id}
                onClick={() => openStudioTab(id)}
                aria-pressed={active}
                title={label}
                className={`group flex w-[58px] flex-col items-center gap-1 rounded-[12px] py-1.5 text-[10.5px] font-medium transition-colors ${
                  active ? "text-sky-700" : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <span
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-[11px] transition-all duration-200 group-active:scale-90 ${
                    active
                      ? "bg-gradient-to-br from-sky-500 to-indigo-500 text-white shadow-[0_8px_20px_-8px_rgb(79_70_229/0.8)]"
                      : "group-hover:bg-slate-100"
                  }`}
                >
                  <Icon size={18} />
                </span>
                {label}
              </button>
            );
          })}
          <div className="mt-auto flex flex-col items-center gap-1 pt-2">
            <button
              onClick={() => setShowShortcuts(true)}
              title="Keyboard shortcuts (?)"
              aria-label="Keyboard shortcuts"
              className="inline-flex h-9 w-9 items-center justify-center rounded-[11px] text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <Keyboard size={17} />
            </button>
          </div>
        </nav>

        {/* Flyout panel */}
        {panelOpen && (
        <div className="absolute inset-y-0 left-[68px] z-20 flex w-[300px] flex-col border-r border-slate-200/70 bg-white/95 shadow-2xl backdrop-blur-xl animate-flyout-in lg:static lg:shadow-none">
          <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-200/60 px-4">
            <span className="text-[13px] font-semibold tracking-tight text-slate-900">
              {STUDIO_TABS.find((t) => t.id === activeSidebarTab)?.label}
            </span>
            <button
              onClick={() => setPanelOpen(false)}
              aria-label="Close panel"
              title="Close panel"
              className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <PanelLeftClose size={15} />
            </button>
          </div>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">

          {/* TAB 1: Certificate Fields & Dynamic Variables */}
          {activeSidebarTab === "elements" && (
            <div className="space-y-4">
              <div>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Standard Certificate Variables
                </h3>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => addElement("variable", "student_name")}
                    className="bg-slate-50 border border-slate-200/90 hover:border-sky-400 hover:bg-sky-50/50 p-2 rounded-xl text-left transition-all group"
                  >
                    <div className="text-[11px] font-bold text-slate-900 group-hover:text-sky-700">
                      Student Name
                    </div>
                    <div className="text-[9px] font-mono text-slate-500">{"{{student_name}}"}</div>
                  </button>
                  <button
                    onClick={() => addElement("variable", "reg_no")}
                    className="bg-slate-50 border border-slate-200/90 hover:border-sky-400 hover:bg-sky-50/50 p-2 rounded-xl text-left transition-all group"
                  >
                    <div className="text-[11px] font-bold text-slate-900 group-hover:text-sky-700">
                      Reg. Number
                    </div>
                    <div className="text-[9px] font-mono text-slate-500">{"{{reg_no}}"}</div>
                  </button>
                  <button
                    onClick={() => addElement("variable", "college_name")}
                    className="bg-slate-50 border border-slate-200/90 hover:border-sky-400 hover:bg-sky-50/50 p-2 rounded-xl text-left transition-all group"
                  >
                    <div className="text-[11px] font-bold text-slate-900 group-hover:text-sky-700">
                      College Name
                    </div>
                    <div className="text-[9px] font-mono text-slate-500">{"{{college_name}}"}</div>
                  </button>
                  <button
                    onClick={() => addElement("variable", "dept")}
                    className="bg-slate-50 border border-slate-200/90 hover:border-sky-400 hover:bg-sky-50/50 p-2 rounded-xl text-left transition-all group"
                  >
                    <div className="text-[11px] font-bold text-slate-900 group-hover:text-sky-700">
                      Department
                    </div>
                    <div className="text-[9px] font-mono text-slate-500">{"{{dept}}"}</div>
                  </button>
                  <button
                    onClick={() => addElement("variable", "domain")}
                    className="bg-slate-50 border border-slate-200/90 hover:border-sky-400 hover:bg-sky-50/50 p-2 rounded-xl text-left transition-all group"
                  >
                    <div className="text-[11px] font-bold text-slate-900 group-hover:text-sky-700">
                      Domain / Project
                    </div>
                    <div className="text-[9px] font-mono text-slate-500">{"{{domain}}"}</div>
                  </button>
                  <button
                    onClick={() => addElement("variable", "certificate_number")}
                    className="bg-slate-50 border border-slate-200/90 hover:border-sky-400 hover:bg-sky-50/50 p-2 rounded-xl text-left transition-all group"
                  >
                    <div className="text-[11px] font-bold text-slate-900 group-hover:text-sky-700">
                      Cert. Number
                    </div>
                    <div className="text-[9px] font-mono text-slate-500">{"{{certificate_number}}"}</div>
                  </button>
                  <button
                    onClick={() => addElement("variable", "start_date")}
                    className="bg-slate-50 border border-slate-200/90 hover:border-sky-400 hover:bg-sky-50/50 p-2 rounded-xl text-left transition-all group"
                  >
                    <div className="text-[11px] font-bold text-slate-900 group-hover:text-sky-700">
                      Start Date
                    </div>
                    <div className="text-[9px] font-mono text-slate-500">{"{{start_date}}"}</div>
                  </button>
                  <button
                    onClick={() => addElement("variable", "end_date")}
                    className="bg-slate-50 border border-slate-200/90 hover:border-sky-400 hover:bg-sky-50/50 p-2 rounded-xl text-left transition-all group"
                  >
                    <div className="text-[11px] font-bold text-slate-900 group-hover:text-sky-700">
                      End Date
                    </div>
                    <div className="text-[9px] font-mono text-slate-500">{"{{end_date}}"}</div>
                  </button>
                </div>
              </div>

              <div>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Typography Blocks
                </h3>
                <div className="space-y-1.5">
                  <button
                    onClick={() =>
                      addElement("text", undefined, undefined, "CERTIFICATE OF COMPLETION")
                    }
                    className="w-full bg-slate-50 hover:bg-slate-100 border border-slate-200 p-2 rounded-xl text-left transition-colors flex items-center justify-between"
                  >
                    <span className="text-xs font-bold text-slate-800">Heading Title</span>
                    <span className="text-[10px] text-slate-500 font-mono">Formal Display</span>
                  </button>
                  <button
                    onClick={() =>
                      addElement("text", undefined, undefined, "THIS IS TO CERTIFY THAT")
                    }
                    className="w-full bg-slate-50 hover:bg-slate-100 border border-slate-200 p-2 rounded-xl text-left transition-colors flex items-center justify-between"
                  >
                    <span className="text-xs font-medium text-slate-800">Subtitle Ribbon</span>
                    <span className="text-[10px] text-slate-500 font-mono">Spaced</span>
                  </button>
                  <button
                    onClick={() =>
                      addElement(
                        "text",
                        undefined,
                        undefined,
                        "Has successfully accomplished all academic requirements and training obligations."
                      )
                    }
                    className="w-full bg-slate-50 hover:bg-slate-100 border border-slate-200 p-2 rounded-xl text-left transition-colors flex items-center justify-between"
                  >
                    <span className="text-xs text-slate-700">Paragraph Body</span>
                    <span className="text-[10px] text-slate-500 font-mono">Multi-line</span>
                  </button>
                  <button
                    onClick={() => addElement("qr")}
                    className="w-full bg-sky-50 hover:bg-sky-100 border border-sky-200 p-2 rounded-xl text-left transition-colors flex items-center justify-between text-sky-800"
                  >
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <QrCode size={14} className="text-sky-600" />
                      Verification QR Code
                    </span>
                    <span className="text-[10px] font-mono">Dynamic QR</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Lines, Dividers & Rules */}
          {activeSidebarTab === "lines" && (
            <div className="space-y-3">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Ornamental Dividers & Lines
              </h3>
              <button
                onClick={() => addElement("line", undefined, undefined, undefined, "gold-divider")}
                className="w-full bg-slate-50 hover:bg-slate-100 border border-slate-200 p-2.5 rounded-xl text-left transition-all"
              >
                <div className="text-xs font-bold text-amber-800">Gold Diamond Divider</div>
                <div className="h-4 flex items-center justify-center my-1.5">
                  <div className="w-16 h-0.5 bg-amber-500" />
                  <div className="w-2.5 h-2.5 bg-amber-500 rotate-45 mx-1" />
                  <div className="w-16 h-0.5 bg-amber-500" />
                </div>
                <div className="text-[10px] text-slate-500">Classic certificate divider rule</div>
              </button>
              <button
                onClick={() => addElement("line", undefined, undefined, undefined, "double-line")}
                className="w-full bg-slate-50 hover:bg-slate-100 border border-slate-200 p-2.5 rounded-xl text-left transition-all"
              >
                <div className="text-xs font-bold text-slate-800">Double Formal Line</div>
                <div className="my-2 space-y-1">
                  <div className="w-full h-0.5 bg-slate-700" />
                  <div className="w-full h-0.5 bg-slate-700" />
                </div>
                <div className="text-[10px] text-slate-500">Traditional diploma separator</div>
              </button>
              <button
                onClick={() => addElement("line", undefined, undefined, undefined, "line")}
                className="w-full bg-slate-50 hover:bg-slate-100 border border-slate-200 p-2.5 rounded-xl text-left transition-all"
              >
                <div className="text-xs font-bold text-slate-800">Solid Thin Rule</div>
                <div className="w-full h-0.5 bg-sky-700 my-2" />
                <div className="text-[10px] text-slate-500">Clean signature or name underline</div>
              </button>
              <button
                onClick={() => addElement("line", undefined, undefined, undefined, "dashed-line")}
                className="w-full bg-slate-50 hover:bg-slate-100 border border-slate-200 p-2.5 rounded-xl text-left transition-all"
              >
                <div className="text-xs font-bold text-slate-800">Dashed Line</div>
                <div className="w-full border-b-2 border-dashed border-slate-400 my-2" />
                <div className="text-[10px] text-slate-500">Modern technical divider</div>
              </button>
            </div>
          )}

          {/* TAB 3: Badges, Seals & Shapes */}
          {activeSidebarTab === "shapes" && (
            <div className="space-y-3">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Seals, Medals & Frames
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => addElement("shape", undefined, undefined, undefined, "seal")}
                  className="bg-amber-50/70 border border-amber-200 hover:bg-amber-100 p-3 rounded-xl flex flex-col items-center gap-1.5 transition-all text-center"
                >
                  <Award size={24} className="text-amber-600" />
                  <span className="text-xs font-bold text-amber-900">Gold Seal</span>
                  <span className="text-[9px] text-amber-700">Official Crest</span>
                </button>
                <button
                  onClick={() => addElement("shape", undefined, undefined, undefined, "medal")}
                  className="bg-sky-50 border border-sky-200 hover:bg-sky-100 p-3 rounded-xl flex flex-col items-center gap-1.5 transition-all text-center"
                >
                  <ShieldCheck size={24} className="text-sky-600" />
                  <span className="text-xs font-bold text-sky-900">Verified Crest</span>
                  <span className="text-[9px] text-sky-700">Security Badge</span>
                </button>
                <button
                  onClick={() => addElement("shape", undefined, undefined, undefined, "rectangle")}
                  className="bg-slate-50 border border-slate-200 hover:bg-slate-100 p-3 rounded-xl flex flex-col items-center gap-1.5 transition-all text-center"
                >
                  <Square size={22} className="text-slate-600" />
                  <span className="text-xs font-bold text-slate-800">Border Box</span>
                  <span className="text-[9px] text-slate-500">Outer Frame</span>
                </button>
                <button
                  onClick={() => addElement("shape", undefined, undefined, undefined, "rounded")}
                  className="bg-slate-50 border border-slate-200 hover:bg-slate-100 p-3 rounded-xl flex flex-col items-center gap-1.5 transition-all text-center"
                >
                  <div className="w-8 h-4 rounded-full border-2 border-sky-600 bg-sky-100" />
                  <span className="text-xs font-bold text-slate-800">Pill Badge</span>
                  <span className="text-[9px] text-slate-500">ID Container</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 4: Signatures & Assets */}
          {activeSidebarTab === "assets" && (
            <div className="space-y-3">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Signatures & Official Stamps
              </h3>
              {assets.length === 0 ? (
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-center space-y-2">
                  <p className="text-xs text-slate-500">No signature PNGs uploaded yet.</p>
                  <a
                    href="/dashboard/assets"
                    className="text-xs font-bold text-sky-600 hover:underline inline-flex items-center gap-1"
                  >
                    <span>Upload in Asset Library</span>
                    <ExternalLink size={12} />
                  </a>
                </div>
              ) : (
                <div className="space-y-2">
                  {assets.map((asset) => (
                    <button
                      key={asset._id}
                      onClick={() => addElement("signature", undefined, asset.url)}
                      className="w-full bg-slate-50 border border-slate-200 hover:border-sky-400 p-2.5 rounded-xl text-left transition-all flex items-center gap-3"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={asset.url} alt={asset.name} className="w-8 h-8 object-contain bg-white rounded border border-slate-200 p-0.5" />
                      <div className="truncate">
                        <div className="text-xs font-bold text-slate-800 truncate">{asset.name}</div>
                        <div className="text-[10px] text-slate-500 uppercase">{asset.type}</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: Layers Tree */}
          {activeSidebarTab === "layers" && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <span>Active Layers ({elements.length})</span>
                <span className="text-[10px] font-normal lowercase">z-index order</span>
              </div>
              <div className="space-y-1">
                {[...elements].reverse().map((el, revIdx) => {
                  const actualIdx = elements.length - 1 - revIdx;
                  const isSelected = el.id === selectedElementId;
                  let label = `Layer ${actualIdx + 1}: ${el.type}`;
                  if (el.variableKey) label = `Variable: {{${el.variableKey}}}`;
                  else if (el.content) {
                    const plain = el.content.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
                    label = plain.length > 24 ? plain.slice(0, 24) + "…" : plain;
                  }

                  return (
                    <div
                      key={el.id}
                      onClick={() => setSelectedElementId(el.id)}
                      className={`p-2 rounded-lg text-xs font-medium transition-all flex items-center justify-between cursor-pointer ${
                        isSelected
                          ? "bg-sky-600 text-white shadow-xs"
                          : "bg-slate-50 border border-slate-200/80 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <span className="truncate pr-2">{label}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateElementById(el.id, { locked: !el.locked });
                          }}
                          className="opacity-70 hover:opacity-100"
                        >
                          {el.locked ? <Lock size={12} /> : <Unlock size={12} />}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateElementById(el.id, { hidden: !el.hidden });
                          }}
                          className="opacity-70 hover:opacity-100"
                        >
                          {el.hidden ? <EyeOff size={12} /> : <Eye size={12} />}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          </div>
        </div>
        )}

        {/* Canvas stage */}
        <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Floating contextual toolbar (Canva-style, follows the selection) */}
          {(activeTemplate || previewUrl) && !previewMode && (
          <div className="pointer-events-none absolute inset-x-3 top-3 z-30 flex justify-center">
          <div
            key={selectedEl?.id || "none"}
            className="studio-glass pointer-events-auto flex min-h-[44px] max-w-full items-center justify-between gap-3 overflow-x-auto rounded-[14px] px-3 py-1.5 animate-pop"
          >
          {selectedEl && !previewMode ? (
            <div className="flex items-center gap-3 flex-wrap">
              {/* Label / Type Badge */}
              <div className="flex items-center gap-1.5 pr-2 border-r border-slate-200">
                <span className="text-[10px] font-mono uppercase bg-sky-50 text-sky-700 border border-sky-200 px-1.5 py-0.5 rounded font-bold">
                  {selectedEl.type === "variable" ? `{{${selectedEl.variableKey}}}` : selectedEl.type}
                </span>
              </div>

              {/* Typography Controls (When Text or Variable) */}
              {(selectedEl.type === "text" || selectedEl.type === "variable") && (
                <>
                  {/* Font Family Picker */}
                  <SearchableSelect
                    size="sm"
                    searchable
                    aria-label="Font family"
                    value={selectedEl.style?.fontFamily || "Helvetica"}
                    onChange={(v) =>
                      updateSelectedElement({
                        style: { ...selectedEl.style!, fontFamily: v },
                      })
                    }
                    searchPlaceholder="Search fonts…"
                    className="w-40"
                    options={fontOptionsFor(selectedEl.style?.fontFamily || "Helvetica")}
                  />

                  {/* Font Size (+ / - / input) */}
                  <div className="flex items-center bg-slate-50 border border-slate-200 rounded-lg p-0.5">
                    <button
                      onClick={() =>
                        updateSelectedElement({
                          style: {
                            ...selectedEl.style!,
                            fontSize: Math.max(8, (selectedEl.style?.fontSize || 14) - 1),
                          },
                        })
                      }
                      className="p-1 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-200/60"
                    >
                      <Minus size={12} />
                    </button>
                    <input
                      type="number"
                      value={selectedEl.style?.fontSize || 14}
                      onChange={(e) =>
                        updateSelectedElement({
                          style: { ...selectedEl.style!, fontSize: Number(e.target.value) },
                        })
                      }
                      className="w-10 text-center bg-transparent text-xs font-mono font-bold text-slate-900 focus:outline-none"
                    />
                    <button
                      onClick={() =>
                        updateSelectedElement({
                          style: {
                            ...selectedEl.style!,
                            fontSize: (selectedEl.style?.fontSize || 14) + 1,
                          },
                        })
                      }
                      className="p-1 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-200/60"
                    >
                      <Plus size={12} />
                    </button>
                  </div>

                  {/* Bold, Italic, Underline */}
                  <div className="flex items-center bg-slate-50 border border-slate-200 rounded-lg p-0.5">
                    <button
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        if (richEditorRef.current?.applyToSelection("bold")) return;
                        updateSelectedElement({
                          style: {
                            ...selectedEl.style!,
                            fontWeight: (selectedEl.style?.fontWeight || 400) > 500 ? 400 : 700,
                          },
                        });
                      }}
                      className={`p-1.5 rounded transition-colors ${
                        (selectedEl.style?.fontWeight || 400) > 500
                          ? "bg-sky-600 text-white shadow-xs"
                          : "text-slate-600 hover:text-slate-900 hover:bg-slate-200/60"
                      }`}
                      title="Bold"
                    >
                      <Bold size={13} />
                    </button>
                    <button
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        if (richEditorRef.current?.applyToSelection("italic")) return;
                        updateSelectedElement({
                          style: {
                            ...selectedEl.style!,
                            fontStyle:
                              selectedEl.style?.fontStyle === "italic" ? "normal" : "italic",
                          },
                        });
                      }}
                      className={`p-1.5 rounded transition-colors ${
                        selectedEl.style?.fontStyle === "italic"
                          ? "bg-sky-600 text-white shadow-xs"
                          : "text-slate-600 hover:text-slate-900 hover:bg-slate-200/60"
                      }`}
                      title="Italic"
                    >
                      <Italic size={13} />
                    </button>
                    <button
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        if (richEditorRef.current?.applyToSelection("underline")) return;
                        updateSelectedElement({
                          style: {
                            ...selectedEl.style!,
                            textDecoration:
                              selectedEl.style?.textDecoration === "underline" ? "none" : "underline",
                          },
                        });
                      }}
                      className={`p-1.5 rounded transition-colors ${
                        selectedEl.style?.textDecoration === "underline"
                          ? "bg-sky-600 text-white shadow-xs"
                          : "text-slate-600 hover:text-slate-900 hover:bg-slate-200/60"
                      }`}
                      title="Underline"
                    >
                      <Underline size={13} />
                    </button>
                  </div>

                  {/* Color Swatch & Native Color Input */}
                  <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg p-1">
                    <input
                      type="color"
                      value={selectedEl.style?.color || "#000000"}
                      onMouseDown={() => {
                        colorTargetsSelection.current = !!richEditorRef.current?.hasFocus();
                      }}
                      onChange={(e) => {
                        if (
                          colorTargetsSelection.current &&
                          richEditorRef.current?.applyToSelection("foreColor", e.target.value, { useSaved: true })
                        ) {
                          return;
                        }
                        updateSelectedElement({
                          style: { ...selectedEl.style!, color: e.target.value },
                        });
                      }}
                      className="w-5 h-5 rounded border border-slate-300 p-0 cursor-pointer"
                      title="Custom Text Color"
                    />
                    <div className="flex items-center gap-0.5">
                      {CURATED_COLORS.slice(0, 5).map((c) => (
                        <button
                          key={c.value}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            if (richEditorRef.current?.applyToSelection("foreColor", c.value)) return;
                            updateSelectedElement({
                              style: { ...selectedEl.style!, color: c.value },
                            });
                          }}
                          style={{ backgroundColor: c.value }}
                          className="w-3.5 h-3.5 rounded-full border border-slate-300/80 hover:scale-110 transition-transform"
                          title={c.name}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Alignment */}
                  <div className="flex items-center bg-slate-50 border border-slate-200 rounded-lg p-0.5">
                    {(["left", "center", "right"] as const).map((align) => (
                      <button
                        key={align}
                        onClick={() =>
                          updateSelectedElement({
                            style: { ...selectedEl.style!, textAlign: align },
                          })
                        }
                        className={`p-1.5 rounded transition-colors ${
                          (selectedEl.style?.textAlign || "center") === align
                            ? "bg-sky-600 text-white shadow-xs"
                            : "text-slate-600 hover:text-slate-900 hover:bg-slate-200/60"
                        }`}
                        title={`Align ${align}`}
                      >
                        {align === "left" && <AlignLeft size={13} />}
                        {align === "center" && <AlignCenter size={13} />}
                        {align === "right" && <AlignRight size={13} />}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {/* Line / Divider Controls */}
              {selectedEl.type === "line" && (
                <>
                  <SearchableSelect
                    size="sm"
                    searchable
                    aria-label="Line style"
                    value={selectedEl.style?.shapeType || "gold-divider"}
                    onChange={(v) =>
                      updateSelectedElement({
                        style: { ...selectedEl.style!, shapeType: v as CertificateShapeType },
                      })
                    }
                    className="w-44"
                    options={[{ value: "gold-divider", label: "Gold Diamond Divider" }, { value: "double-line", label: "Double Formal Line" }, { value: "line", label: "Single Solid Rule" }, { value: "dashed-line", label: "Dashed Rule" }, { value: "dotted-line", label: "Dotted Rule" }]}
                  />

                  <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg p-1">
                    <span className="text-[10px] text-slate-500 font-medium pl-1">Color:</span>
                    <input
                      type="color"
                      value={selectedEl.style?.color || selectedEl.style?.borderColor || "#c59b27"}
                      onChange={(e) =>
                        updateSelectedElement({
                          style: {
                            ...selectedEl.style!,
                            color: e.target.value,
                            borderColor: e.target.value,
                          },
                        })
                      }
                      className="w-5 h-5 rounded border border-slate-300 p-0 cursor-pointer"
                    />
                  </div>
                </>
              )}

              {/* Shape / Badge Controls */}
              {(selectedEl.type === "shape" || selectedEl.type === "badge") && (
                <>
                  <SearchableSelect
                    size="sm"
                    searchable
                    aria-label="Shape style"
                    value={selectedEl.style?.shapeType || "rectangle"}
                    onChange={(v) =>
                      updateSelectedElement({
                        style: { ...selectedEl.style!, shapeType: v as CertificateShapeType },
                      })
                    }
                    className="w-44"
                    options={[{ value: "rectangle", label: "Rectangle Frame" }, { value: "rounded", label: "Rounded Pill Card" }, { value: "circle", label: "Circle Seal" }, { value: "seal", label: "Gold Verified Seal" }, { value: "medal", label: "Excellence Medal" }]}
                  />

                  <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1">
                    <span className="text-[10px] text-slate-500">Fill:</span>
                    <input
                      type="color"
                      value={selectedEl.style?.backgroundColor || "#fef3c7"}
                      onChange={(e) =>
                        updateSelectedElement({
                          style: { ...selectedEl.style!, backgroundColor: e.target.value },
                        })
                      }
                      className="w-4 h-4 rounded border border-slate-300 p-0 cursor-pointer"
                    />
                    <span className="text-[10px] text-slate-500 pl-1">Border:</span>
                    <input
                      type="color"
                      value={selectedEl.style?.borderColor || "#c59b27"}
                      onChange={(e) =>
                        updateSelectedElement({
                          style: { ...selectedEl.style!, borderColor: e.target.value },
                        })
                      }
                      className="w-4 h-4 rounded border border-slate-300 p-0 cursor-pointer"
                    />
                  </div>
                </>
              )}

              {/* Canvas Alignments & Position Quick Buttons */}
              <div className="flex items-center gap-1 pl-2 border-l border-slate-200">
                <button
                  onClick={alignSelectedCenterHorizontal}
                  title="Center Horizontally on Canvas"
                  className="bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 px-2 py-1 rounded text-xs font-semibold flex items-center gap-1 transition-colors"
                >
                  <AlignCenter size={12} />
                  <span>Center X</span>
                </button>
                <button
                  onClick={alignSelectedCenterVertical}
                  title="Center Vertically on Canvas"
                  className="bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 px-2 py-1 rounded text-xs font-semibold flex items-center gap-1 transition-colors"
                >
                  <span>Center Y</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 px-1 text-[12px] font-medium text-slate-500">
              <Sparkles size={14} className="text-amber-500" />
              <span>Select an element to edit it · Right-click for more · Press <kbd className="rounded border border-slate-200 bg-slate-50 px-1 font-mono text-[10px]">?</kbd> for shortcuts</span>
            </div>
          )}

          {/* Global Toolbar Actions */}
          {selectedEl && !previewMode && (
            <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200 shrink-0">
              <button
                onClick={bringElementForward}
                title="Bring Forward"
                className="p-1.5 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-100"
              >
                <ArrowUp size={13} />
              </button>
              <button
                onClick={sendElementBackward}
                title="Send Backward"
                className="p-1.5 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-100"
              >
                <ArrowDown size={13} />
              </button>
              <button
                onClick={toggleElementLock}
                title={selectedEl.locked ? "Unlock" : "Lock Position"}
                className={`p-1.5 rounded ${
                  selectedEl.locked ? "text-amber-600 bg-amber-50" : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {selectedEl.locked ? <Lock size={13} /> : <Unlock size={13} />}
              </button>
              <button
                onClick={duplicateSelectedElement}
                title="Duplicate (Ctrl+D)"
                className="p-1.5 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-100"
              >
                <Copy size={13} />
              </button>
              <button
                onClick={deleteSelectedElement}
                title="Delete (Delete)"
                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded"
              >
                <Trash2 size={13} />
              </button>
            </div>
          )}
          </div>
          </div>
          )}

          <div
            ref={viewportRef}
            data-studio-bg
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).dataset.studioBg !== undefined) setSelectedElementId(null);
            }}
            className="studio-canvas-bg relative min-h-0 flex-1 overflow-auto"
          >
          {!activeTemplate && !previewUrl ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center text-slate-500">
              <FolderKanban size={48} className="mx-auto text-slate-400" />
              <p className="text-sm font-medium text-slate-700">No certificate template loaded</p>
              <button
                onClick={() => setShowUploadModal(true)}
                className="bg-sky-600 hover:bg-sky-500 text-white px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs"
              >
                <Upload size={14} /> Upload Background File
              </button>
            </div>
          ) : (
            <div data-studio-bg className="grid min-h-full w-max min-w-full place-items-center px-14 pb-24 pt-20">
              {/* Canvas Viewport Scroll Area */}
              <div className="contents">
                <div
                  className="studio-page relative"
                  style={{
                    width: `${canvasWidth}px`,
                    height: `${canvasHeight}px`,
                  }}
                >
                  <div
                    ref={canvasRef}
                    className="light-island relative bg-white overflow-hidden select-none"
                    style={{
                      width: `${canvasWidth}px`,
                      height: `${canvasHeight}px`,
                      backgroundImage: currentBgUrl ? `url("${currentBgUrl}")` : undefined,
                      backgroundSize: "contain",
                      backgroundRepeat: "no-repeat",
                      backgroundPosition: "center",
                    }}
                    onPointerDown={(e) => {
                      if (e.target === e.currentTarget) setSelectedElementId(null);
                    }}
                    onPointerMove={(e) => {
                      if (!(isDragging || isResizing) || !selectedElementId) return;
                      const activeEl = elements.find((el) => el.id === selectedElementId);
                      if (!activeEl || activeEl.locked) return;
                      // Keep receiving moves when the pointer leaves the page
                      if (!e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId);
                      movedRef.current = true;

                      const page = { width: tmplWidth, height: tmplHeight };
                      const targets = snapTargetsFor(activeEl.id);
                      const snapping = snapToCenter && !e.altKey;
                      const threshold = 6 * invScale;

                      if (isDragging) {
                        const rect = e.currentTarget.getBoundingClientRect();
                        let box: SnapBox = {
                          x: (e.clientX - rect.left) * invScale - dragOffset.x,
                          y: (e.clientY - rect.top) * invScale - dragOffset.y,
                          width: activeEl.position.width,
                          height: activeEl.position.height,
                        };
                        // Shift: lock to the dominant axis
                        if (e.shiftKey) {
                          const s0 = dragStartRef.current;
                          if (Math.abs(box.x - s0.x) >= Math.abs(box.y - s0.y)) box.y = s0.y;
                          else box.x = s0.x;
                        }
                        box = snapping
                          ? snapMove(box, targets, page, threshold)
                          : { ...box, x: Math.round(box.x), y: Math.round(box.y) };
                        box = clampMove(box, page);
                        setGuides(snapping ? computeGuides(box, targets, page) : []);
                        updateSelectedElement({ position: { ...activeEl.position, x: box.x, y: box.y } });
                      } else if (isResizing && resizeHandle) {
                        const handle = resizeHandle as ResizeHandle;
                        const dx = (e.clientX - resizeInitBox.mouseX) * invScale;
                        const dy = (e.clientY - resizeInitBox.mouseY) * invScale;
                        let box = resizeBox(resizeInitBox, handle, dx, dy, e.shiftKey);
                        box = snapping && !e.shiftKey
                          ? snapResize(box, handle, targets, page, threshold)
                          : { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) };
                        box = clampResize(box, page);
                        setGuides(snapping ? computeGuides(box, targets, page) : []);
                        updateSelectedElement({ position: box });
                      }
                    }}
                    onPointerUp={endPointerGesture}
                    onPointerCancel={endPointerGesture}
                  >
                    {/* Smart guides (page = sky, element = pink) */}
                    {guides.map((g, i) => (
                      <div
                        key={`${g.axis}-${g.kind}-${i}`}
                        className="pointer-events-none absolute z-40"
                        style={
                          g.axis === "x"
                            ? { left: g.pos * scale - 0.5, top: g.from * scale, width: 1, height: Math.max(1, (g.to - g.from) * scale), background: g.kind === "page" ? "#0ea5e9" : "#ec4899" }
                            : { top: g.pos * scale - 0.5, left: g.from * scale, height: 1, width: Math.max(1, (g.to - g.from) * scale), background: g.kind === "page" ? "#0ea5e9" : "#ec4899" }
                        }
                      />
                    ))}

                    {/* Canvas Elements */}
                    {elements.map((el) => {
                      if (el.hidden && previewMode) return null;

                      const isSelected = el.id === selectedElementId;
                      const elLeft = el.position.x * scale;
                      const elTop = el.position.y * scale;
                      const elWidth = el.position.width * scale;
                      const elHeight = el.position.height * scale;
                      const elFontSize = (el.style?.fontSize || 14) * scale;

                      const isTimes = (el.style?.fontFamily || "Helvetica")
                        .toLowerCase()
                        .includes("times");
                      const elFontFamily = isTimes
                        ? '"Times New Roman", Times, Georgia, serif'
                        : el.style?.fontFamily || "Helvetica, sans-serif";

                      return (
                        <div
                          key={el.id}
                          onDoubleClick={(e) => {
                            if (previewMode || el.type !== "text") return;
                            e.stopPropagation();
                            setSelectedElementId(el.id);
                            setIsDragging(false);
                            // Jump to the rich text editor in the properties panel
                            setTimeout(() => {
                              const editor = document.getElementById("element-rich-text");
                              editor?.scrollIntoView({ block: "center", behavior: "smooth" });
                              editor?.focus();
                            }, 50);
                          }}
                          onContextMenu={(e) => {
                            if (previewMode) return;
                            e.preventDefault();
                            e.stopPropagation();
                            setSelectedElementId(el.id);
                            setCtxMenu({ x: e.clientX, y: e.clientY });
                          }}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setSelectedElementId(el.id);
                            if (e.button !== 0) return;
                            movedRef.current = false;
                            dragStartRef.current = { x: el.position.x, y: el.position.y };
                            if (!previewMode && !el.locked) {
                              setIsDragging(true);
                              const rect = canvasRef.current?.getBoundingClientRect();
                              if (rect) {
                                const mouseX = (e.clientX - rect.left) * invScale;
                                const mouseY = (e.clientY - rect.top) * invScale;
                                setDragOffset({
                                  x: mouseX - el.position.x,
                                  y: mouseY - el.position.y,
                                });
                              }
                            }
                          }}
                          className={`absolute select-none flex items-center justify-center transition-shadow ${
                            previewMode
                              ? "cursor-default"
                              : isSelected
                              ? "ring-2 ring-sky-500 shadow-[0_0_0_5px_rgb(14_165_233/0.14)] z-20 cursor-grab active:cursor-grabbing"
                              : "border border-dashed border-slate-400/45 hover:border-solid hover:border-sky-500 hover:shadow-[0_0_0_3px_rgb(14_165_233/0.12)] z-10 cursor-grab"
                          }`}
                          style={{
                            left: `${elLeft}px`,
                            top: `${elTop}px`,
                            width: `${elWidth}px`,
                            height: `${elHeight}px`,
                            color: el.style?.color || "#0f172a",
                            fontSize: `${elFontSize}px`,
                            fontFamily: elFontFamily,
                            fontWeight: el.style?.fontWeight || 400,
                            fontStyle: el.style?.fontStyle || "normal",
                            textDecoration: el.style?.textDecoration || "none",
                            textAlign: el.style?.textAlign || "center",
                            opacity: el.style?.opacity ?? 1,
                            borderRadius: el.style?.borderRadius ? `${el.style.borderRadius * scale}px` : undefined,
                            backgroundColor: el.style?.backgroundColor,
                            borderWidth: el.style?.borderWidth ? `${el.style.borderWidth * scale}px` : undefined,
                            borderColor: el.style?.borderColor,
                            borderStyle: el.style?.borderStyle || (el.style?.borderWidth ? "solid" : undefined),
                            letterSpacing: el.style?.letterSpacing ? `${el.style.letterSpacing * scale}px` : undefined,
                            padding: "2px 4px",
                          }}
                        >
                          {/* TEXT + VARIABLE: same markup & styling rules as the PDF engine */}
                          {(el.type === "text" || el.type === "variable") && (
                            <FitText
                              fontSize={elFontSize}
                              minFontSize={(el.smartFit?.minFontSize || 8) * scale}
                              enabled={el.smartFit?.enabled !== false}
                              style={{
                                textAlign: el.style?.textAlign || "center",
                                lineHeight: el.style?.lineHeight || 1.25,
                                overflowWrap: "anywhere",
                              }}
                            >
                              {previewMode ? (
                                <RichTextView
                                  markup={resolveElementMarkup(el, previewData, (k) => `[${k}]`)}
                                  base={elementBaseStyle(el)}
                                />
                              ) : el.type === "variable" && el.variableKey !== "program_text" ? (
                                <span
                                  className="rounded bg-sky-100/90 px-1 ring-1 ring-sky-300"
                                  style={{
                                    color: elementBaseStyle(el).color,
                                    fontWeight: elementBaseStyle(el).bold ? 700 : 400,
                                  }}
                                >
                                  {"{{" + (el.variableKey || "variable") + "}}"}
                                </span>
                              ) : (
                                <RichTextView
                                  markup={el.content || "Double-click to edit text"}
                                  base={elementBaseStyle(el)}
                                  highlightVariables
                                />
                              )}
                            </FitText>
                          )}

                          {/* LINE TYPE */}
                          {el.type === "line" && (
                            <div className="w-full h-full flex items-center justify-center pointer-events-none">
                              {el.style?.shapeType === "gold-divider" ? (
                                <div className="w-full flex items-center justify-center">
                                  <div
                                    className="flex-1 h-0.5"
                                    style={{ backgroundColor: el.style?.color || "#c59b27" }}
                                  />
                                  <div
                                    className="w-2.5 h-2.5 rotate-45 mx-1"
                                    style={{ backgroundColor: el.style?.color || "#c59b27" }}
                                  />
                                  <div
                                    className="flex-1 h-0.5"
                                    style={{ backgroundColor: el.style?.color || "#c59b27" }}
                                  />
                                </div>
                              ) : el.style?.shapeType === "double-line" ? (
                                <div className="w-full space-y-1">
                                  <div
                                    className="w-full h-0.5"
                                    style={{ backgroundColor: el.style?.color || "#475569" }}
                                  />
                                  <div
                                    className="w-full h-0.5"
                                    style={{ backgroundColor: el.style?.color || "#475569" }}
                                  />
                                </div>
                              ) : (
                                <div
                                  className="w-full"
                                  style={{
                                    borderBottomWidth: `${Math.max(1, (el.style?.borderWidth || 2) * scale)}px`,
                                    borderBottomColor: el.style?.color || "#c59b27",
                                    borderBottomStyle:
                                      el.style?.shapeType === "dashed-line"
                                        ? "dashed"
                                        : el.style?.shapeType === "dotted-line"
                                        ? "dotted"
                                        : "solid",
                                  }}
                                />
                              )}
                            </div>
                          )}

                          {/* SHAPE & BADGE TYPE */}
                          {(el.type === "shape" || el.type === "badge") && (
                            <div className="w-full h-full flex items-center justify-center pointer-events-none">
                              {el.style?.shapeType === "seal" ? (
                                <div className="flex flex-col items-center justify-center text-amber-600">
                                  <Award size={Math.min(elWidth * 0.7, elHeight * 0.7)} />
                                </div>
                              ) : el.style?.shapeType === "medal" ? (
                                <div className="flex flex-col items-center justify-center text-sky-600">
                                  <ShieldCheck size={Math.min(elWidth * 0.7, elHeight * 0.7)} />
                                </div>
                              ) : null}
                            </div>
                          )}

                          {/* QR CODE TYPE */}
                          {el.type === "qr" && (
                            <div className="w-full h-full bg-white/95 border border-slate-300 flex flex-col items-center justify-center p-1 shadow-2xs rounded">
                              <QrCode size={Math.min(elWidth * 0.7, elHeight * 0.7)} className="text-slate-900" />
                              <span className="text-[8px] font-mono text-slate-600 leading-tight">QR Code</span>
                            </div>
                          )}

                          {/* SIGNATURE / IMAGE TYPE */}
                          {(el.type === "signature" || el.type === "stamp" || el.type === "image") && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={el.cloudinaryUrl}
                              alt="signature"
                              className="w-full h-full object-contain pointer-events-none"
                            />
                          )}

                          {/* 8 INTERACTIVE RESIZE HANDLES (Canva Style) */}
                          {isSelected && !previewMode && !el.locked && (
                            <>
                              {/* Corner Handles */}
                              <div
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  setIsResizing(true);
                                  setResizeHandle("nw");
                                  setResizeInitBox({
                                    x: el.position.x,
                                    y: el.position.y,
                                    width: el.position.width,
                                    height: el.position.height,
                                    mouseX: e.clientX,
                                    mouseY: e.clientY,
                                  });
                                }}
                                className="absolute -top-1.5 -left-1.5 w-3 h-3 bg-white border-2 border-sky-600 rounded-full cursor-nwse-resize z-30 shadow-xs"
                              />
                              <div
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  setIsResizing(true);
                                  setResizeHandle("ne");
                                  setResizeInitBox({
                                    x: el.position.x,
                                    y: el.position.y,
                                    width: el.position.width,
                                    height: el.position.height,
                                    mouseX: e.clientX,
                                    mouseY: e.clientY,
                                  });
                                }}
                                className="absolute -top-1.5 -right-1.5 w-3 h-3 bg-white border-2 border-sky-600 rounded-full cursor-nesw-resize z-30 shadow-xs"
                              />
                              <div
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  setIsResizing(true);
                                  setResizeHandle("se");
                                  setResizeInitBox({
                                    x: el.position.x,
                                    y: el.position.y,
                                    width: el.position.width,
                                    height: el.position.height,
                                    mouseX: e.clientX,
                                    mouseY: e.clientY,
                                  });
                                }}
                                className="absolute -bottom-1.5 -right-1.5 w-3 h-3 bg-white border-2 border-sky-600 rounded-full cursor-nwse-resize z-30 shadow-xs"
                              />
                              <div
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  setIsResizing(true);
                                  setResizeHandle("sw");
                                  setResizeInitBox({
                                    x: el.position.x,
                                    y: el.position.y,
                                    width: el.position.width,
                                    height: el.position.height,
                                    mouseX: e.clientX,
                                    mouseY: e.clientY,
                                  });
                                }}
                                className="absolute -bottom-1.5 -left-1.5 w-3 h-3 bg-white border-2 border-sky-600 rounded-full cursor-nesw-resize z-30 shadow-xs"
                              />

                              {/* Edge Squeeze Handles */}
                              <div
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  setIsResizing(true);
                                  setResizeHandle("n");
                                  setResizeInitBox({
                                    x: el.position.x,
                                    y: el.position.y,
                                    width: el.position.width,
                                    height: el.position.height,
                                    mouseX: e.clientX,
                                    mouseY: e.clientY,
                                  });
                                }}
                                className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-4 h-2 bg-sky-600 rounded-full cursor-ns-resize z-30 shadow-xs"
                              />
                              <div
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  setIsResizing(true);
                                  setResizeHandle("s");
                                  setResizeInitBox({
                                    x: el.position.x,
                                    y: el.position.y,
                                    width: el.position.width,
                                    height: el.position.height,
                                    mouseX: e.clientX,
                                    mouseY: e.clientY,
                                  });
                                }}
                                className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-4 h-2 bg-sky-600 rounded-full cursor-ns-resize z-30 shadow-xs"
                              />
                              <div
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  setIsResizing(true);
                                  setResizeHandle("w");
                                  setResizeInitBox({
                                    x: el.position.x,
                                    y: el.position.y,
                                    width: el.position.width,
                                    height: el.position.height,
                                    mouseX: e.clientX,
                                    mouseY: e.clientY,
                                  });
                                }}
                                className="absolute top-1/2 -left-1.5 -translate-y-1/2 w-2 h-4 bg-sky-600 rounded-full cursor-ew-resize z-30 shadow-xs"
                              />
                              <div
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  setIsResizing(true);
                                  setResizeHandle("e");
                                  setResizeInitBox({
                                    x: el.position.x,
                                    y: el.position.y,
                                    width: el.position.width,
                                    height: el.position.height,
                                    mouseX: e.clientX,
                                    mouseY: e.clientY,
                                  });
                                }}
                                className="absolute top-1/2 -right-1.5 -translate-y-1/2 w-2 h-4 bg-sky-600 rounded-full cursor-ew-resize z-30 shadow-xs"
                              />

                              {/* Dimension Tooltip Pill */}
                              <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-slate-900/90 text-white text-[9px] font-mono px-2 py-0.5 rounded shadow-lg pointer-events-none whitespace-nowrap z-40">
                                W: {Math.round(el.position.width)} × H: {Math.round(el.position.height)} pt
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

            </div>
          )}
          </div>

          {/* Floating zoom dock */}
          {(activeTemplate || previewUrl) && (
            <div className="pointer-events-none absolute inset-x-0 bottom-4 z-30 flex justify-center px-3">
              <div className="studio-glass pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-full px-1.5 py-1 text-xs">
                <button
                  onClick={() => setZoom(zoom / 1.2)}
                  title="Zoom out (Ctrl -)"
                  aria-label="Zoom out"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                >
                  <ZoomOut size={15} />
                </button>
                <input
                  type="range"
                  min={10}
                  max={400}
                  step={1}
                  value={Math.round(zoom * 100)}
                  onChange={(e) => setZoom(Number(e.target.value) / 100)}
                  aria-label="Zoom level"
                  className="studio-range hidden w-28 sm:block"
                />
                <button
                  onClick={() => setZoom(zoom * 1.2)}
                  title="Zoom in (Ctrl +)"
                  aria-label="Zoom in"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                >
                  <ZoomIn size={15} />
                </button>
                <button
                  onClick={() => setZoom(1)}
                  title="Actual size (Ctrl 1)"
                  className="h-8 w-14 rounded-full font-mono text-[12px] font-semibold tabular-nums text-slate-800 transition-colors hover:bg-slate-100"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <span className="mx-0.5 h-5 w-px bg-slate-200" />
                <button
                  onClick={() => setZoomSetting("fit")}
                  aria-pressed={zoomSetting === "fit"}
                  title="Fit page to screen (Ctrl 0)"
                  className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition-colors ${
                    zoomSetting === "fit" ? "bg-sky-50 text-sky-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Scan size={14} /> Fit
                </button>
                <button
                  onClick={() => setSnapToCenter(!snapToCenter)}
                  aria-pressed={snapToCenter}
                  title="Smart snapping to page and other elements (hold Alt to bypass)"
                  className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition-colors ${
                    snapToCenter ? "bg-pink-50 text-pink-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Magnet size={14} /> Snap
                </button>
                <span className="mx-0.5 h-5 w-px bg-slate-200" />
                <span className="hidden px-2 font-mono text-[11px] text-slate-500 md:inline">
                  {isPortrait ? "A4 Portrait" : "A4 Landscape"} · {Math.round(tmplWidth)}×{Math.round(tmplHeight)}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Inspector (always docked on wide screens, slides over on smaller ones when something is selected) */}
        <aside
          aria-label="Element properties"
          className={`${
            selectedEl ? "absolute inset-y-0 right-0 z-20 block shadow-2xl animate-inspector-in" : "hidden"
          } w-[300px] shrink-0 space-y-4 overflow-y-auto border-l border-slate-200/70 bg-white/95 p-4 backdrop-blur-xl xl:static xl:block xl:shadow-none xl:animate-none`}
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Element Properties
            </h2>
            {selectedEl && (
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] bg-sky-50 text-sky-700 border border-sky-200 px-2 py-0.5 rounded font-mono uppercase font-bold">
                  {selectedEl.type}
                </span>
                <button
                  onClick={() => setSelectedElementId(null)}
                  aria-label="Deselect"
                  title="Deselect (Esc)"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-900"
                >
                  <X size={14} />
                </button>
              </div>
            )}
          </div>

          {!selectedEl ? (
            <div className="space-y-4">
              <div className="rounded-[14px] border border-slate-200/80 bg-slate-50/70 p-3.5">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">Page</div>
                <div className="mt-1 text-[14px] font-semibold tracking-tight text-slate-900">
                  {isPortrait ? "A4 Portrait" : "A4 Landscape"}
                </div>
                <div className="font-mono text-[11.5px] text-slate-500">
                  {Math.round(tmplWidth)} × {Math.round(tmplHeight)} pt · {elements.length} element{elements.length === 1 ? "" : "s"}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={applyAutoArrange}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] border border-amber-200 bg-amber-50 text-[12px] font-medium text-amber-800 transition-colors hover:bg-amber-100"
                >
                  <Wand2 size={13} /> Auto layout
                </button>
                <button
                  onClick={() => setShowUploadModal(true)}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] border border-slate-200 bg-white text-[12px] font-medium text-slate-700 transition-colors hover:bg-slate-50"
                >
                  <Upload size={13} className="text-sky-600" /> Background
                </button>
              </div>
              <div className="space-y-2 py-8 text-center">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-50 to-indigo-50 text-sky-600 ring-1 ring-sky-100">
                  <MousePointer2 size={22} />
                </span>
                <p className="text-[13px] font-semibold text-slate-800">Nothing selected</p>
                <p className="mx-auto max-w-[220px] text-[11.5px] leading-relaxed text-slate-500">
                  Click a field, line or badge to edit it. Right-click for quick actions, drag to move — guides snap to the page and other elements.
                </p>
              </div>
              <button
                onClick={() => setShowShortcuts(true)}
                className="flex w-full items-center justify-between rounded-[10px] border border-slate-200 bg-white px-3 py-2 text-[12px] font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                <span className="inline-flex items-center gap-2">
                  <Keyboard size={14} className="text-slate-400" /> Keyboard shortcuts
                </span>
                <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 font-mono text-[10px] text-slate-500">?</kbd>
              </button>
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              {/* Position & Size (pt) */}
              <div>
                <label className="block text-slate-700 font-bold mb-2">Position & Size (pt)</label>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-[10px] text-slate-500 block mb-0.5">X Position</span>
                    <input
                      type="number"
                      value={Math.round(selectedEl.position.x)}
                      disabled={selectedEl.locked}
                      onChange={(e) =>
                        updateSelectedElement({
                          position: { ...selectedEl.position, x: Number(e.target.value) },
                        })
                      }
                      className="w-full bg-slate-50 border border-slate-200 text-slate-900 rounded-lg px-2 py-1 text-xs focus:bg-white focus:border-sky-500 font-mono"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block mb-0.5">Y Position</span>
                    <input
                      type="number"
                      value={Math.round(selectedEl.position.y)}
                      disabled={selectedEl.locked}
                      onChange={(e) =>
                        updateSelectedElement({
                          position: { ...selectedEl.position, y: Number(e.target.value) },
                        })
                      }
                      className="w-full bg-slate-50 border border-slate-200 text-slate-900 rounded-lg px-2 py-1 text-xs focus:bg-white focus:border-sky-500 font-mono"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block mb-0.5">Width</span>
                    <input
                      type="number"
                      value={Math.round(selectedEl.position.width)}
                      disabled={selectedEl.locked}
                      onChange={(e) =>
                        updateSelectedElement({
                          position: { ...selectedEl.position, width: Number(e.target.value) },
                        })
                      }
                      className="w-full bg-slate-50 border border-slate-200 text-sky-700 font-bold rounded-lg px-2 py-1 text-xs focus:bg-white focus:border-sky-500 font-mono"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block mb-0.5">Height</span>
                    <input
                      type="number"
                      value={Math.round(selectedEl.position.height)}
                      disabled={selectedEl.locked}
                      onChange={(e) =>
                        updateSelectedElement({
                          position: { ...selectedEl.position, height: Number(e.target.value) },
                        })
                      }
                      className="w-full bg-slate-50 border border-slate-200 text-sky-700 font-bold rounded-lg px-2 py-1 text-xs focus:bg-white focus:border-sky-500 font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Variable Config */}
              {selectedEl.type === "variable" && (
                <div className="pt-2 border-t border-slate-200 space-y-1.5">
                  <label className="block text-slate-700 font-bold">Dynamic Variable Key</label>
                  <input
                    type="text"
                    list="template-variable-keys"
                    value={selectedEl.variableKey || ""}
                    onChange={(e) =>
                      updateSelectedElement({
                        variableKey: e.target.value.toLowerCase().replace(/[^a-z0-9_]+/g, "_"),
                      })
                    }
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 rounded-lg px-2 py-1 text-xs font-mono focus:bg-white focus:border-sky-500"
                  />
                  <datalist id="template-variable-keys">
                    {TEMPLATE_VARIABLES.map((v) => (
                      <option key={v.key} value={v.key}>
                        {v.label}
                      </option>
                    ))}
                    <option value="program_text">Program paragraph</option>
                  </datalist>
                  <p className="text-[10px] text-slate-500 leading-snug">
                    Filled from the Excel column with this name. Use bold / colour in Typography for the whole value, or
                    convert to a Text element to mix it with other words.
                  </p>
                  {selectedEl.variableKey !== "program_text" && (
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedElement({
                          type: "text",
                          content: `{{${selectedEl.variableKey || "student_name"}}}`,
                          variableKey: undefined,
                        })
                      }
                      className="w-full rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-bold text-sky-700 hover:bg-sky-100"
                    >
                      Convert to editable Text (mix words + variables)
                    </button>
                  )}
                </div>
              )}

              {/* Text Content: rich editor (bold / italic / underline / colour any word or variable) */}
              {(selectedEl.type === "text" ||
                (selectedEl.type === "variable" && selectedEl.variableKey === "program_text")) && (
                <div className="pt-2 border-t border-slate-200 space-y-1.5">
                  <label className="block text-slate-700 font-bold">
                    {selectedEl.type === "text" ? "Text Content" : "Default Program Text"}
                  </label>
                  <RichTextEditor
                    ref={richEditorRef}
                    key={selectedEl.id}
                    id="element-rich-text"
                    value={selectedEl.content || ""}
                    base={elementBaseStyle(selectedEl)}
                    serif={isSerifFamily(selectedEl.style?.fontFamily)}
                    variables={TEMPLATE_VARIABLES}
                    onChange={(markup) => updateSelectedElement({ content: markup })}
                  />
                </div>
              )}

              {/* Typography */}
              {(selectedEl.type === "text" || selectedEl.type === "variable") && (
                <div className="pt-2 border-t border-slate-200 space-y-2">
                  <label className="block text-slate-700 font-bold">Typography & Spacing</label>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[10px] text-slate-500 block mb-0.5">Font Size</span>
                      <input
                        type="number"
                        value={selectedEl.style?.fontSize || 14}
                        onChange={(e) =>
                          updateSelectedElement({
                            style: { ...selectedEl.style!, fontSize: Number(e.target.value) },
                          })
                        }
                        className="w-full bg-slate-50 border border-slate-200 text-slate-900 rounded-lg px-2 py-1 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block mb-0.5">Line Spacing</span>
                      <input
                        type="number"
                        step="0.1"
                        value={selectedEl.style?.lineHeight || 1.3}
                        onChange={(e) =>
                          updateSelectedElement({
                            style: { ...selectedEl.style!, lineHeight: Number(e.target.value) },
                          })
                        }
                        className="w-full bg-slate-50 border border-slate-200 text-slate-900 rounded-lg px-2 py-1 text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* SmartFit & Overflow Protection */}
              {(selectedEl.type === "text" || selectedEl.type === "variable") && (
                <div className="pt-2 border-t border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-slate-700 font-bold">Text Overflow Protection</label>
                    <input
                      type="checkbox"
                      checked={selectedEl.smartFit?.enabled ?? true}
                      onChange={(e) =>
                        updateSelectedElement({
                          smartFit: {
                            enabled: e.target.checked,
                            maxLines: selectedEl.smartFit?.maxLines || 2,
                            minFontSize: selectedEl.smartFit?.minFontSize || 10,
                            wordWrap: selectedEl.smartFit?.wordWrap ?? true,
                          },
                        })
                      }
                      className="rounded border-slate-300 text-sky-600 focus:ring-0 cursor-pointer"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[10px] text-slate-500 block mb-0.5">Min Font Size</span>
                      <input
                        type="number"
                        value={selectedEl.smartFit?.minFontSize || 10}
                        onChange={(e) =>
                          updateSelectedElement({
                            smartFit: {
                              ...selectedEl.smartFit!,
                              minFontSize: Number(e.target.value),
                            },
                          })
                        }
                        className="w-full bg-slate-50 border border-slate-200 rounded px-2 py-0.5 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block mb-0.5">Max Lines</span>
                      <input
                        type="number"
                        value={selectedEl.smartFit?.maxLines || 2}
                        onChange={(e) =>
                          updateSelectedElement({
                            smartFit: {
                              ...selectedEl.smartFit!,
                              maxLines: Number(e.target.value),
                            },
                          })
                        }
                        className="w-full bg-slate-50 border border-slate-200 rounded px-2 py-0.5 text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="pt-3 border-t border-slate-200 flex gap-2">
                <button
                  type="button"
                  onClick={duplicateSelectedElement}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors border border-slate-200"
                >
                  <Copy size={13} />
                  Duplicate
                </button>
                <button
                  type="button"
                  onClick={deleteSelectedElement}
                  className="flex-1 bg-rose-50 hover:bg-rose-100 text-rose-700 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors border border-rose-200"
                >
                  <Trash2 size={13} />
                  Delete
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Upload Modal */}
      {showUploadModal && (
        <Portal>
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-md animate-backdrop-in dark:bg-black/60"
          onMouseDown={(e) => e.target === e.currentTarget && setShowUploadModal(false)}
        >
          <div className="w-full max-w-md space-y-4 rounded-[22px] bg-white/95 p-6 shadow-[0_40px_120px_-30px_rgb(15_23_42/0.55)] ring-1 ring-black/5 backdrop-blur-2xl animate-window-in dark:bg-[var(--card-elevated)] dark:ring-white/10">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Upload size={18} className="text-sky-600" />
                Upload New Template
              </h2>
              <button
                onClick={() => setShowUploadModal(false)}
                className="text-slate-400 hover:text-slate-600 text-xs font-medium"
              >
                ✕ Cancel
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Upload a blank certificate background in <strong>PDF</strong> or <strong>Image (PNG/JPG)</strong> format.
            </p>

            {error && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-600 text-xs flex items-center gap-2">
                <AlertCircle size={15} />
                {error}
              </div>
            )}

            <form onSubmit={handleCreateNewTemplate} className="space-y-4">
              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1">Document type</span>
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Document type">
                  {([
                    ["certificate", "Certificate", "Issued on completion"],
                    ["offer_letter", "Offer letter", "Sent when a student applies"],
                  ] as const).map(([value, label, hint]) => (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={newKind === value}
                      onClick={() => setNewKind(value)}
                      className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                        newKind === value
                          ? "border-sky-500 bg-sky-50 ring-1 ring-sky-500"
                          : "border-slate-200 bg-slate-50 hover:bg-white"
                      }`}
                    >
                      <span className="block text-xs font-semibold text-slate-900">{label}</span>
                      <span className="block text-[11px] text-slate-500">{hint}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Template Title</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Softmusk Internship Certificate 2026"
                  required
                  className="w-full bg-slate-50 border border-slate-200 text-slate-900 rounded-lg px-3 py-2 text-xs focus:outline-none focus:bg-white focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Background Base File (PDF or PNG/JPG)
                </label>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFileSelect(file);
                  }}
                  required
                  className="w-full bg-slate-50 border border-slate-200 text-slate-600 rounded-lg px-3 py-2 text-xs file:mr-3 file:py-1 file:px-3 file:rounded-md file:border-0 file:bg-sky-600 file:text-white file:text-xs hover:file:bg-sky-500 cursor-pointer"
                />
                {renderingPdf && (
                  <p className="text-[11px] text-sky-600 mt-1.5 flex items-center gap-1">
                    <RefreshCw size={12} className="animate-spin" /> Rendering high-resolution PDF preview...
                  </p>
                )}
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2 rounded-lg text-xs font-medium transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || renderingPdf}
                  className="flex-1 bg-sky-600 hover:bg-sky-500 text-white py-2 rounded-lg text-xs font-semibold disabled:opacity-50 transition-colors shadow-sm shadow-sky-600/20"
                >
                  {saving ? "Creating..." : "Create & Open Template"}
                </button>
              </div>
            </form>
          </div>
        </div>
        </Portal>
      )}

      {ctxMenu && selectedEl && (
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          onClose={() => setCtxMenu(null)}
          items={[
            { label: "Copy", icon: <Copy size={14} />, shortcut: "Ctrl+C", onSelect: copySelectedElement },
            { label: "Cut", icon: <Scissors size={14} />, shortcut: "Ctrl+X", onSelect: cutSelectedElement },
            { label: "Paste", icon: <ClipboardPaste size={14} />, shortcut: "Ctrl+V", onSelect: pasteElement, disabled: !clipboard },
            { label: "Duplicate", icon: <Plus size={14} />, shortcut: "Ctrl+D", onSelect: duplicateSelectedElement },
            { type: "separator" },
            { label: "Bring to front", icon: <BringToFront size={14} />, shortcut: "Ctrl+Shift+]", onSelect: bringElementToFront },
            { label: "Bring forward", icon: <ArrowUp size={14} />, shortcut: "Ctrl+]", onSelect: bringElementForward },
            { label: "Send backward", icon: <ArrowDown size={14} />, shortcut: "Ctrl+[", onSelect: sendElementBackward },
            { label: "Send to back", icon: <SendToBack size={14} />, shortcut: "Ctrl+Shift+[", onSelect: sendElementToBack },
            { type: "separator" },
            { label: "Center horizontally", icon: <AlignCenter size={14} />, onSelect: alignSelectedCenterHorizontal },
            { label: "Center vertically", icon: <AlignJustify size={14} className="rotate-90" />, onSelect: alignSelectedCenterVertical },
            { type: "separator" },
            {
              label: selectedEl.locked ? "Unlock" : "Lock",
              icon: selectedEl.locked ? <Unlock size={14} /> : <Lock size={14} />,
              shortcut: "Ctrl+Shift+L",
              onSelect: toggleElementLock,
            },
            {
              label: selectedEl.hidden ? "Show" : "Hide",
              icon: selectedEl.hidden ? <Eye size={14} /> : <EyeOff size={14} />,
              onSelect: toggleElementHide,
            },
            { type: "separator" },
            { label: "Delete", icon: <Trash2 size={14} />, shortcut: "Del", danger: true, onSelect: deleteSelectedElement },
          ]}
        />
      )}
      <ShortcutsSheet open={showShortcuts} onClose={() => setShowShortcuts(false)} />
    </div>
  );
}
