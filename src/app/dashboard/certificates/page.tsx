"use client";

import React, { useState, useEffect, useMemo } from "react";
import { cachedFetch, isCached, peekJSON } from "@/lib/client-cache";
import {
  Award,
  FileText,
  UploadCloud,
  CheckCircle,
  ExternalLink,
  RefreshCw,
  FileSpreadsheet,
  Download,
  AlertTriangle,
  XCircle,
  Archive,
  RotateCcw,
  Mail,
  Eye,
  Copy,
  Check,
  Send,
  X,
  ShieldCheck,
  QrCode,
  Search,
  Filter,
  Trash2,
  Edit3,
} from "lucide-react";
import * as XLSX from "xlsx";
import OfficialStamp from "@/components/OfficialStamp";
import { formatCertificateDate, toDateInputValue } from "@/lib/format-date";
import { useToast } from "@/components/ui/toast";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { DataToolbar } from "@/components/ui/data-toolbar";

import { CertificateElement } from "@/types/template";
import { formatStudentNameWithSalutation } from "@/lib/recipient-data";
import { elementBaseStyle, resolveElementMarkup } from "@/lib/element-markup";
import { buildExportPaths, certificateCollege, ExportGroupBy, safeFileSegment } from "@/lib/export-naming";
import { RichTextView } from "@/components/editor/RichTextView";
import { ConfirmDialog, Portal } from "@/components/ui/kit";
import { DatePicker } from "@/components/ui/date-picker";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { DocumentPreview, type PreviewDoc } from "@/components/ui/document-preview";

interface SetupVariable {
  key: string;
  label: string;
  type?: string;
  required?: boolean;
}

interface Setup {
  _id: string;
  name: string;
  programText?: string;
  variables?: SetupVariable[];
  templateId?: {
    _id: string;
    name: string;
    backgroundUrl?: string;
    width?: number;
    height?: number;
    elements?: CertificateElement[];
  };
}

/** Row action segment inside the Inspect · Edit · PDF group. */
const rowSeg =
  "group inline-flex h-7 items-center gap-1.5 rounded-[8px] px-2.5 text-[12px] font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/50";

interface CertificateItem {
  _id: string;
  certificateId?: string;
  certificateNumber: string;
  studentName: string;
  pdfUrl: string;
  pngUrl: string;
  issuedAt: string;
  status: string;
  verificationToken?: string;
  recipientData?: Record<string, unknown>;
  lastEmailedTo?: string;
  lastEmailedAt?: string;
  createdAt?: string;
  documentType?: "certificate" | "offer_letter";
  batchId?: { _id: string; name?: string; createdAt?: string } | string | null;
  setupId?: { _id: string; name?: string } | string | null;
}

interface BatchItem {
  _id: string;
  name: string;
  total?: number;
  certificateCount?: number;
  createdAt?: string;
}

type SortMode = "newest" | "oldest" | "name" | "college" | "number";

const SINGLE_ISSUED = "__single__";

function certBatchId(cert: CertificateItem): string {
  if (!cert.batchId) return "";
  return typeof cert.batchId === "string" ? cert.batchId : cert.batchId._id;
}

function certBatchName(cert: CertificateItem, batches: BatchItem[]): string {
  if (!cert.batchId) return "";
  if (typeof cert.batchId !== "string" && cert.batchId.name) return cert.batchId.name;
  const id = certBatchId(cert);
  return batches.find((b) => b._id === id)?.name || "Excel Batch";
}

function certSetupName(cert: CertificateItem): string {
  return cert.setupId && typeof cert.setupId !== "string" ? cert.setupId.name || "" : "";
}

/** Local YYYY-MM-DD for comparing against <input type="date"> values */
function localDay(value?: string): string {
  if (!value) return "";
  const d = new Date(value);
  if (isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function triggerDownload(blob: Blob, fileName: string) {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => window.URL.revokeObjectURL(url), 60_000);
}

interface PreflightSummary {
  total: number;
  ready: number;
  wrapped: number;
  fontReduced: number;
  errors: number;
}

interface PreflightRow {
  rowNumber: number;
  studentName: string;
  regNo?: string;
  collegeName?: string;
  dept?: string;
  domain?: string;
  startDate?: string;
  endDate?: string;
  data: Record<string, unknown>;
  status: "ready" | "wrapped" | "font_reduced" | "overflow_error";
  missingFields?: string[];
}

export default function CertificatesPage() {
  const { success, error, info } = useToast();
  const [certificates, setCertificates] = useState<CertificateItem[]>(
    () => peekJSON<{ certificates?: CertificateItem[] }>("/api/certificates?type=all")?.certificates ?? []
  );
  const [setups, setSetups] = useState<Setup[]>(() => peekJSON<{ setups?: Setup[] }>("/api/setups")?.setups ?? []);
  const [activeTab, setActiveTab] = useState<"library" | "individual" | "excel">("library");
  const [loadingData, setLoadingData] = useState(() => !isCached("/api/certificates?type=all", "/api/setups"));

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "issued" | "revoked">("all");
  const [docTypeFilter, setDocTypeFilter] = useState<"all" | "certificate" | "offer_letter">("all");
  const [batchFilter, setBatchFilter] = useState("all");
  const [collegeFilter, setCollegeFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("newest");
  const [batches, setBatches] = useState<BatchItem[]>(() => peekJSON<{ batches?: BatchItem[] }>("/api/batches")?.batches ?? []);

  // Selection & Export State
  const [selectedCertIds, setSelectedCertIds] = useState<string[]>([]);
  const [exporting, setExporting] = useState(false);
  const [exportGroupBy, setExportGroupBy] = useState<ExportGroupBy>("none");
  const [exportProgress, setExportProgress] = useState<{ done: number; total: number } | null>(null);
  const [excelFileName, setExcelFileName] = useState("");
  const [deletingBulk, setDeletingBulk] = useState(false);

  // Dynamic Single Entry Form State
  const [selectedSetupId, setSelectedSetupId] = useState("");
  const [dynamicFormData, setDynamicFormData] = useState<Record<string, string>>({
    student_name: "Rahul Sharma",
    course: "Full Stack Development",
    duration: "6 Months",
  });
  const [generating, setGenerating] = useState(false);
  const [generatedResult, setGeneratedResult] = useState<CertificateItem | null>(null);

  // Excel, Batch Persistence & Preflight State
  const [excelRows, setExcelRows] = useState<Record<string, unknown>[]>([]);
  const [preflightSummary, setPreflightSummary] = useState<PreflightSummary | null>(null);
  const [preflightRows, setPreflightRows] = useState<PreflightRow[]>([]);
  const [preflightLoading, setPreflightLoading] = useState(false);
  const [preflightError, setPreflightError] = useState<string | null>(null);
  const [bulkGenerating, setBulkGenerating] = useState(false);
  const [bulkProgress, setBulkProgress] = useState(0);
  const [failedRows, setFailedRows] = useState<number[]>([]);
  const [bulkErrorMessage, setBulkErrorMessage] = useState<string | null>(null);
  const [batchId, setBatchId] = useState<string | null>(null);

  // Quick Inspect & Email Dispatch Modals (Enterprise features inspired by Daylink)
  const [inspectCert, setInspectCert] = useState<CertificateItem | null>(null);
  const [previewDoc, setPreviewDoc] = useState<PreviewDoc | null>(null);
  const closePreview = React.useCallback(() => setPreviewDoc(null), []);
  const [emailModalCert, setEmailModalCert] = useState<CertificateItem | null>(null);
  const [emailRecipient, setEmailRecipient] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState<string | null>(null);
  const [copiedCertId, setCopiedCertId] = useState<string | null>(null);

  // Edit Certificate Modal State
  const [editCert, setEditCert] = useState<CertificateItem | null>(null);
  const [editFormData, setEditFormData] = useState<Record<string, string>>({});
  const [editSaving, setEditSaving] = useState(false);

  // Edit Preflight Row Modal State
  const [editPreflightIndex, setEditPreflightIndex] = useState<number | null>(null);
  const [editPreflightRowData, setEditPreflightRowData] = useState<Record<string, string>>({});

  // Page popups: Esc closes the top one and the page behind stops scrolling.
  const anyPopupOpen = !!(inspectCert || emailModalCert || editCert || editPreflightIndex !== null);
  useEffect(() => {
    if (!anyPopupOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector('[role="dialog"]')) return; // a confirm sheet handles its own Esc
      if (editPreflightIndex !== null) setEditPreflightIndex(null);
      else if (editCert) setEditCert(null);
      else if (emailModalCert) setEmailModalCert(null);
      else setInspectCert(null);
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [anyPopupOpen, inspectCert, emailModalCert, editCert, editPreflightIndex]);

  useEffect(() => {
    if (editCert) {
      const r = editCert.recipientData || {};
      setEditFormData({
        student_name: editCert.studentName || String(r.student_name || r["STUDENT NAME"] || r.name || ""),
        reg_no: String(r.reg_no || r["REG.NO"] || r["REG NO"] || r.registration_no || ""),
        college_name: String(r.college_name || r["COLLEGE NAME"] || r.college || r.institution || ""),
        dept: String(r.dept || r["DEPT"] || r.department || r.branch || ""),
        domain: String(r.domain || r["DOMAIN"] || r.project || r.project_domain || ""),
        start_date: String(r.start_date || r["START DATE"] || r["Start Date"] || r.from_date || r.from || ""),
        end_date: String(r.end_date || r["END DATE"] || r["End Date"] || r.to_date || r.to || r.completion_date || ""),
        issue_date: String(r.issue_date || r["ISSUE DATE"] || editCert.issuedAt || ""),
        status: editCert.status || "issued",
      });
    }
  }, [editCert]);

  const fetchData = async () => {
    setLoadingData(!isCached("/api/certificates?type=all"));
    // Each part renders as soon as it arrives: the document list doesn't wait for setups or batches.
    const certs = cachedFetch("/api/certificates?type=all")
      .then((r) => r.json())
      .then((d) => {
        if (d.certificates) setCertificates(d.certificates);
      })
      .finally(() => setLoadingData(false));
    const setupsJob = cachedFetch("/api/setups")
      .then((r) => r.json())
      .then((d) => {
        if (d.setups) {
          setSetups(d.setups);
          if (d.setups.length > 0) setSelectedSetupId((cur) => cur || d.setups[0]._id);
        }
      });
    const batchesJob = cachedFetch("/api/batches")
      .then((r) => (r.ok ? r.json() : {}))
      .then((d: { batches?: BatchItem[] }) => {
        if (Array.isArray(d.batches)) setBatches(d.batches);
      })
      .catch(() => undefined);
    const results = await Promise.allSettled([certs, setupsJob, batchesJob]);
    if (results.slice(0, 2).some((r) => r.status === "rejected")) {
      console.error(results);
      error("Failed to load certificates and setups", "Network Error");
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const activeSetup = setups.find((s) => s._id === selectedSetupId);

  const getSetupVariables = (setup?: Setup) => {
    if (!setup) return [];

    // Build a lookup map from stored variables for label/type/required
    const varMap = new Map<string, SetupVariable>();
    if (setup.variables && setup.variables.length > 0) {
      setup.variables.forEach((v) => varMap.set(v.key, v));
    }

    const keysSet = new Set<string>();

    // 1. Collect keys from explicit setup variables (preserves order)
    if (setup.variables && setup.variables.length > 0) {
      setup.variables.forEach((v) => keysSet.add(v.key));
    }

    // 2. Parse keys from programText (for any extra mustache keys)
    if (setup.programText) {
      Array.from(setup.programText.matchAll(/\{\{\s*(\w+)\s*\}\}/g)).forEach((m) => keysSet.add(m[1]));
    }

    // 3. Parse keys from bound visual template variable elements
    if (setup.templateId?.elements) {
      setup.templateId.elements.forEach((el) => {
        if (el.variableKey) keysSet.add(el.variableKey);
        if (el.content) {
          Array.from(el.content.matchAll(/\{\{\s*(\w+)\s*\}\}/g)).forEach((m) => keysSet.add(m[1]));
        }
      });
    }

    const allKeys = Array.from(keysSet);
    if (allKeys.length > 0) {
      return allKeys.map((key) => {
        const stored = varMap.get(key);
        return {
          key,
          // Use stored label if available, else auto-generate from key
          label: stored?.label || key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
          // Use stored type if available, else infer from key name
          type: stored?.type || (key.includes("date") ? "date" : "text"),
          // Use stored required flag if available, else default true
          required: stored?.required !== undefined ? stored.required : true,
        };
      });
    }

    return [
      { key: "student_name", label: "Student Full Name", type: "text", required: true },
      { key: "course", label: "Course Title", type: "text", required: true },
      { key: "duration", label: "Duration", type: "text", required: false },
    ];
  };

  useEffect(() => {
    if (activeSetup) {
      const vars = getSetupVariables(activeSetup);
      const initialData: Record<string, string> = {};
      vars.forEach((v) => {
        if (v.key === "student_name") initialData[v.key] = "Rahul Sharma";
        else if (v.key === "course") initialData[v.key] = "Full Stack Development";
        else if (v.key === "duration") initialData[v.key] = "6 Months";
        else initialData[v.key] = dynamicFormData[v.key] || "";
      });
      setDynamicFormData(initialData);
    }
  }, [selectedSetupId, activeSetup]);

  const handleIndividualGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSetupId) return;
    setGenerating(true);
    setGeneratedResult(null);

    try {
      const recipientData = {
        ...dynamicFormData,
        ...(dynamicFormData.completion_date
          ? { completion_date: dynamicFormData.completion_date }
          : dynamicFormData.end_date
          ? { completion_date: dynamicFormData.end_date }
          : {}),
      };

      const res = await fetch("/api/certificates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ setupId: selectedSetupId, recipientData }),
      });

      const data = await res.json();
      if (res.ok && data.certificateId) {
        setGeneratedResult(data);
        success(`Certificate ${data.certificateNumber || ""} generated successfully!`, "Issuance Complete");
        fetchData();
      } else {
        error(data.error || "Failed to generate certificate", "Generation Failed");
      }
    } catch (e) {
      console.error(e);
      error(e instanceof Error ? e.message : "Error generating certificate", "Engine Error");
    } finally {
      setGenerating(false);
    }
  };

  const getVerificationUrl = (cert: CertificateItem) => {
    const origin =
      typeof window !== "undefined" &&
      !window.location.origin.includes("localhost") &&
      !window.location.origin.includes("127.0.0.1") &&
      !window.location.origin.includes("vercel.app")
        ? window.location.origin
        : "https://smc.onqeva.in";
    return `${origin}/verify/${cert.verificationToken || cert._id}`;
  };

  const copyVerificationLink = (cert: CertificateItem) => {
    if (typeof window === "undefined") return;
    const url = getVerificationUrl(cert);
    navigator.clipboard.writeText(url);
    setCopiedCertId(cert._id);
    success(`Verification URL copied to clipboard!`, "Link Copied");
    setTimeout(() => setCopiedCertId(null), 2500);
  };

  const openEmailModal = (cert: CertificateItem) => {
    setEmailModalCert(cert);
    const existingEmail =
      (cert.recipientData?.student_email as string) ||
      (cert.recipientData?.email as string) ||
      cert.lastEmailedTo ||
      "";
    setEmailRecipient(existingEmail);
    setEmailFeedback(null);
  };

  const handleSendEmail = async () => {
    if (!emailModalCert || !emailRecipient) return;
    setSendingEmail(true);
    setEmailFeedback(null);

    try {
      const res = await fetch(`/api/certificates/${emailModalCert._id}/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: emailRecipient }),
      });
      const data = await res.json();
      if (res.ok && data.sent === false && data.mailto) {
        window.location.href = data.mailto;
        setEmailFeedback(data.message || "Opening your mail app…");
        success("Message prepared in your mail app.", "Ready to send");
        fetchData();
      } else if (res.ok) {
        setEmailFeedback(`Certificate successfully dispatched to ${emailRecipient}!`);
        success(`Certificate dispatched to ${emailRecipient}!`, "Email Delivered");
        fetchData();
      } else {
        const msg = data.error || "Failed to dispatch email";
        setEmailFeedback(`Error: ${msg}`);
        error(msg, "Email Error");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error dispatching email";
      setEmailFeedback(msg);
      error(msg, "Email Error");
    } finally {
      setSendingEmail(false);
    }
  };

  const downloadSampleExcel = () => {
    const sampleData = [
      {
        "STUDENT NAME": "Ruchita Lavar",
        "STUDENT EMAIL": "ruchita.lavar@example.com",
        "REG.NO": "2GI22CS001",
        "COLLEGE NAME": "KLS Gogte Institute of Technology",
        "DEPT": "Computer Science & Engineering",
        "DOMAIN": "AI Powered Full Stack Development",
        "START DATE": "25-May-2026",
        "END DATE": "14-Aug-2026",
      },
      {
        "STUDENT NAME": "Aditya Paranjape",
        "STUDENT EMAIL": "aditya.paranjape@example.com",
        "REG.NO": "528CS23303",
        "COLLEGE NAME": "Yashwantrao Bhonsale Institute of Technology",
        "DEPT": "Computer Engineering",
        "DOMAIN": "Web Development & Cloud Services",
        "START DATE": "25-May-2026",
        "END DATE": "14-Aug-2026",
      },
      {
        "STUDENT NAME": "Rahul Patil",
        "STUDENT EMAIL": "rahul.patil@example.com",
        "REG.NO": "2GI22CS045",
        "COLLEGE NAME": "KLS Gogte Institute of Technology",
        "DEPT": "Information Science & Engineering",
        "DOMAIN": "Cloud Architecture & DevOps",
        "START DATE": "25-May-2026",
        "END DATE": "14-Aug-2026",
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Students");
    XLSX.writeFile(wb, "Softmusk_Students_Template.xlsx");
  };

  const handleExcelFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    // Reset so selecting the same file again (after fixing it) still triggers onChange
    input.value = "";
    if (!file) return;

    setBulkErrorMessage(null);
    setPreflightError(null);
    setPreflightSummary(null);
    setPreflightRows([]);
    setBulkProgress(0);

    const reader = new FileReader();
    reader.onerror = () => setPreflightError("Could not read the selected file. Please try again.");
    reader.onload = async (evt) => {
      try {
        const buffer = evt.target?.result as ArrayBuffer;
        const wb = XLSX.read(new Uint8Array(buffer), { type: "array", cellDates: false });
        // First sheet that actually has data rows
        let data: Record<string, unknown>[] = [];
        for (const sheetName of wb.SheetNames) {
          const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName], {
            defval: "",
            raw: true,
          });
          if (rows.length > 0) {
            data = rows;
            break;
          }
        }

        // Trim header names and drop rows that are completely blank
        data = data
          .map((row) => {
            const clean: Record<string, unknown> = {};
            for (const [key, value] of Object.entries(row)) {
              const header = String(key).trim();
              if (!header || /^__EMPTY/.test(header)) continue;
              clean[header] = typeof value === "string" ? value.trim() : value;
            }
            return clean;
          })
          .filter((row) => Object.values(row).some((v) => v !== "" && v !== null && v !== undefined));

        if (data.length === 0) {
          setExcelRows([]);
          setPreflightError("Spreadsheet contains 0 data rows. Please check file contents.");
          return;
        }

        setExcelRows(data);
        setExcelFileName(file.name.replace(/\.(xlsx|xls|csv)$/i, ""));
        setFailedRows([]);
        setBatchId(null);
        info(`${data.length} row(s) loaded from ${file.name}`, "Spreadsheet Loaded");

        if (selectedSetupId) {
          runPreflightCheck(selectedSetupId, data);
        } else {
          setPreflightError("Select a Program Setup to run the preflight check.");
        }
      } catch (err) {
        setPreflightError(err instanceof Error ? err.message : "Error reading spreadsheet file");
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const runPreflightCheck = async (setupId: string, rows: Record<string, unknown>[]) => {
    setPreflightLoading(true);
    setPreflightError(null);
    try {
      const res = await fetch("/api/preflight", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ setupId, rows }),
      });
      const data = await res.json();
      if (res.ok && data.summary) {
        setPreflightSummary(data.summary);
        setPreflightRows(data.rows);
      } else {
        setPreflightError(data.error || "Preflight check failed on server");
      }
    } catch (e) {
      console.error("Preflight error:", e);
      setPreflightError(e instanceof Error ? e.message : "Preflight network error");
    } finally {
      setPreflightLoading(false);
    }
  };

  const handleBulkGenerate = async (onlyFailed = false) => {
    if (!selectedSetupId || excelRows.length === 0) return;
    setBulkGenerating(true);
    setBulkErrorMessage(null);

    let currentBatchId = batchId;

    // Create persistent CertificateBatch document if starting fresh
    if (!currentBatchId) {
      try {
        const batchRes = await fetch("/api/batches", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            setupId: selectedSetupId,
            name: `${excelFileName || "Excel Upload"} — ${new Date().toLocaleString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}`,
            total: excelRows.length,
          }),
        });
        const batchData = await batchRes.json();
        if (batchData.batch) {
          currentBatchId = batchData.batch._id;
          setBatchId(currentBatchId);
        }
      } catch (e) {
        console.error("Batch init error:", e);
      }
    }

    const failedList: number[] = [];
    const rowsToProcess = onlyFailed ? failedRows : excelRows.map((_, idx) => idx);
    let lastErrorReason = "";

    for (let i = 0; i < rowsToProcess.length; i++) {
      const rowIdx = rowsToProcess[i];
      const row = excelRows[rowIdx];
      const rowNum = rowIdx + 1;

      try {
        const res = await fetch("/api/certificates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            setupId: selectedSetupId,
            recipientData: row,
            batchId: currentBatchId,
            rowNumber: rowNum,
          }),
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          lastErrorReason = errData.error || `HTTP ${res.status}`;
          failedList.push(rowIdx);
        }
      } catch (err) {
        lastErrorReason = err instanceof Error ? err.message : "Network failure";
        console.error(`Row ${rowNum} error:`, err);
        failedList.push(rowIdx);
      }

      setBulkProgress(Math.round(((i + 1) / rowsToProcess.length) * 100));
    }

    setFailedRows(failedList);
    setBulkGenerating(false);

    if (currentBatchId) {
      await fetch("/api/batches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchId: currentBatchId, failed: failedList.length }),
      }).catch(() => null);
    }

    await fetchData();
    if (failedList.length === 0) {
      success(`All ${rowsToProcess.length} certificates generated successfully!`, "Bulk Generation Complete");
      if (currentBatchId) {
        setBatchFilter(currentBatchId);
        setSelectedCertIds([]);
      }
      setActiveTab("library");
    } else {
      error(`Bulk generation finished with ${failedList.length} failed row(s)`, "Generation Notice");
      setBulkErrorMessage(`Generation completed with ${failedList.length} failed row(s): ${lastErrorReason}`);
    }
  };

  // Apple-style confirm sheet instead of the browser's native confirm().
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: React.ReactNode;
    confirmLabel: string;
    tone: "primary" | "danger";
    resolve: (ok: boolean) => void;
  } | null>(null);
  const askConfirm = (opts: { title: string; message: React.ReactNode; confirmLabel: string; tone?: "primary" | "danger" }) =>
    new Promise<boolean>((resolve) => setConfirmState({ tone: "primary", ...opts, resolve }));
  const settleConfirm = (ok: boolean) => {
    confirmState?.resolve(ok);
    setConfirmState(null);
  };

  const handleRevoke = async (certId: string) => {
    const ok = await askConfirm({
      title: "Revoke certificate?",
      message: "Anyone scanning its QR code or opening the verification link will see it marked REVOKED.",
      confirmLabel: "Revoke",
      tone: "danger",
    });
    if (!ok) return;
    try {
      const res = await fetch(`/api/certificates/${certId}/revoke`, { method: "POST" });
      if (res.ok) {
        info("Certificate revoked successfully", "Revocation Applied");
        fetchData();
      } else {
        error("Failed to revoke certificate", "Revocation Failed");
      }
    } catch (e) {
      console.error(e);
      error("Failed to revoke certificate", "Network Error");
    }
  };

  const handleDelete = async (certId: string, certNumber: string) => {
    const ok = await askConfirm({
      title: `Delete ${certNumber}?`,
      message: "The record and its stored PDF and PNG files are removed permanently. This can't be undone.",
      confirmLabel: "Delete permanently",
      tone: "danger",
    });
    if (!ok) return;
    try {
      const res = await fetch(`/api/certificates/${certId}`, { method: "DELETE" });
      if (res.ok) {
        info(`Certificate ${certNumber} permanently deleted`, "Deleted");
        setSelectedCertIds((prev) => prev.filter((id) => id !== certId));
        fetchData();
      } else {
        const data = await res.json();
        error(data.error || "Failed to delete certificate", "Delete Failed");
      }
    } catch (e) {
      console.error(e);
      error("Failed to delete certificate", "Network Error");
    }
  };

  const handleBulkDelete = async () => {
    if (selectedCertIds.length === 0) return;
    const count = selectedCertIds.length;
    const confirmMessage =
      count === 1
        ? "Permanently delete 1 selected certificate?\n\nThis will remove the record from the database AND delete the generated PDF and PNG files from Cloudinary storage.\n\nThis action CANNOT be undone."
        : `Permanently delete ${count} selected certificates?\n\nThis will remove all ${count} records from the database AND delete all their generated PDFs and PNGs from Cloudinary storage.\n\nThis action CANNOT be undone.`;

    if (!(await askConfirm({ title: count === 1 ? "Delete 1 certificate?" : `Delete ${count} certificates?`, message: confirmMessage, confirmLabel: "Delete permanently", tone: "danger" }))) return;

    setDeletingBulk(true);
    try {
      const res = await fetch("/api/certificates", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedCertIds }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        success(
          data.message || `Successfully deleted ${count} certificate(s) and their Cloudinary assets.`,
          "Bulk Delete Completed"
        );
        setSelectedCertIds([]);
        await fetchData();
      } else {
        error(data.error || "Failed to delete selected certificates", "Bulk Delete Error");
      }
    } catch (err) {
      console.error("Bulk delete error:", err);
      error(err instanceof Error ? err.message : "Network error during deletion", "Network Error");
    } finally {
      setDeletingBulk(false);
    }
  };

  const handleSaveEditCertificate = async () => {
    if (!editCert) return;
    setEditSaving(true);
    try {
      const res = await fetch(`/api/certificates/${editCert._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentName: editFormData.student_name,
          status: editFormData.status,
          recipientData: editFormData,
        }),
      });
      const data = await res.json();
      if (res.ok && data.certificate) {
        setCertificates((prev) =>
          prev.map((c) => (c._id === editCert._id ? { ...c, ...data.certificate } : c))
        );
        success(`Certificate ${editCert.certificateNumber} updated successfully!`, "Updated");
        setEditCert(null);
      } else {
        error(data.error || "Failed to update certificate", "Update Failed");
      }
    } catch (err) {
      error(err instanceof Error ? err.message : "Error saving certificate", "Network Error");
    } finally {
      setEditSaving(false);
    }
  };

  const handleStartEditPreflightRow = (index: number) => {
    const row = preflightRows[index];
    if (!row) return;
    setEditPreflightIndex(index);
    setEditPreflightRowData({
      student_name: row.studentName,
      reg_no: row.regNo || "",
      college_name: row.collegeName || "",
      dept: row.dept || "",
      domain: row.domain || "",
      start_date: row.startDate || "",
      end_date: row.endDate || "",
    });
  };

  const handleSavePreflightRow = () => {
    if (editPreflightIndex === null) return;
    const updatedExcel = [...excelRows];
    updatedExcel[editPreflightIndex] = {
      ...updatedExcel[editPreflightIndex],
      ...editPreflightRowData,
      "STUDENT NAME": editPreflightRowData.student_name,
      "REG.NO": editPreflightRowData.reg_no,
      "COLLEGE NAME": editPreflightRowData.college_name,
      "DEPT": editPreflightRowData.dept,
      "DOMAIN": editPreflightRowData.domain,
      "START DATE": editPreflightRowData.start_date,
      "END DATE": editPreflightRowData.end_date,
    };
    setExcelRows(updatedExcel);

    const updatedPreflight = [...preflightRows];
    const target = updatedPreflight[editPreflightIndex];
    if (target) {
      target.studentName = editPreflightRowData.student_name || target.studentName;
      target.regNo = editPreflightRowData.reg_no;
      target.collegeName = editPreflightRowData.college_name;
      target.dept = editPreflightRowData.dept;
      target.domain = editPreflightRowData.domain;
      target.startDate = editPreflightRowData.start_date;
      target.endDate = editPreflightRowData.end_date;
      target.data = { ...target.data, ...editPreflightRowData };
      target.status = "ready";
    }
    setPreflightRows(updatedPreflight);
    setEditPreflightIndex(null);
    if (selectedSetupId) runPreflightCheck(selectedSetupId, updatedExcel);
    success(`Row #${editPreflightIndex + 1} updated!`, "Row Updated");
  };

  const missingFieldCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of preflightRows) {
      for (const field of row.missingFields || []) counts.set(field, (counts.get(field) || 0) + 1);
    }
    return [...counts.entries()];
  }, [preflightRows]);

  // Sample data for the live preview, normalised the same way the server does
  const previewData = useMemo(() => {
    const data: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(dynamicFormData)) {
      if (value === undefined || value === null || String(value).trim() === "") continue;
      data[key] = key.includes("date") ? formatCertificateDate(value) : value;
    }
    data.program_text = activeSetup?.programText || "";
    data.certificate_number = data.certificate_number || "CERT-2026-000001";
    data.issue_date = data.issue_date || formatCertificateDate(new Date().toISOString().slice(0, 10));
    return data;
  }, [dynamicFormData, activeSetup]);

  // ---------------------------------------------------------------------------
  // Library filters, sorting & selection
  // ---------------------------------------------------------------------------

  const batchOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string; count: number; createdAt: string }>();
    for (const cert of certificates) {
      const id = certBatchId(cert);
      if (!id) continue;
      const entry = map.get(id);
      if (entry) {
        entry.count++;
      } else {
        const meta = batches.find((b) => b._id === id);
        map.set(id, {
          id,
          name: certBatchName(cert, batches),
          count: 1,
          createdAt: meta?.createdAt || (typeof cert.batchId === "object" && cert.batchId?.createdAt) || cert.issuedAt || "",
        });
      }
    }
    return [...map.values()].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }, [certificates, batches]);

  const singleIssuedCount = useMemo(() => certificates.filter((c) => !certBatchId(c)).length, [certificates]);

  const collegeOptions = useMemo(() => {
    const map = new Map<string, { name: string; count: number }>();
    for (const cert of certificates) {
      const college = certificateCollege(cert);
      if (!college) continue;
      const key = college.toLowerCase();
      const entry = map.get(key);
      if (entry) entry.count++;
      else map.set(key, { name: college, count: 1 });
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [certificates]);

  const filteredCertificates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = certificates.filter((cert) => {
      if (q) {
        const haystack = [
          cert.studentName,
          cert.certificateNumber,
          certBatchName(cert, batches),
          ...Object.values(cert.recipientData || {}).map((v) => (typeof v === "string" || typeof v === "number" ? String(v) : "")),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (docTypeFilter === "offer_letter" && cert.documentType !== "offer_letter") return false;
      if (docTypeFilter === "certificate" && cert.documentType === "offer_letter") return false;
      if (statusFilter === "revoked" && cert.status !== "revoked") return false;
      if (statusFilter === "issued" && cert.status === "revoked") return false;
      if (batchFilter !== "all") {
        const id = certBatchId(cert);
        if (batchFilter === SINGLE_ISSUED ? !!id : id !== batchFilter) return false;
      }
      if (collegeFilter !== "all" && certificateCollege(cert).toLowerCase() !== collegeFilter) return false;
      if (dateFrom || dateTo) {
        const day = localDay(cert.issuedAt || cert.createdAt);
        if (!day) return false;
        if (dateFrom && day < dateFrom) return false;
        if (dateTo && day > dateTo) return false;
      }
      return true;
    });

    const time = (c: CertificateItem) => new Date(c.issuedAt || c.createdAt || 0).getTime() || 0;
    const plainName = (c: CertificateItem) => String(c.studentName || "").replace(/^Mr\.\/\s*Ms\.\s*/i, "");
    const byNumber = (a: CertificateItem, b: CertificateItem) =>
      String(a.certificateNumber).localeCompare(String(b.certificateNumber), undefined, { numeric: true });

    return list.sort((a, b) => {
      switch (sortMode) {
        case "oldest":
          return time(a) - time(b) || byNumber(a, b);
        case "name":
          return plainName(a).localeCompare(plainName(b)) || byNumber(a, b);
        case "college":
          return (
            (certificateCollege(a) || "￿").localeCompare(certificateCollege(b) || "￿") ||
            plainName(a).localeCompare(plainName(b))
          );
        case "number":
          return byNumber(a, b);
        default:
          return time(b) - time(a) || byNumber(b, a);
      }
    });
  }, [certificates, batches, searchQuery, docTypeFilter, statusFilter, batchFilter, collegeFilter, dateFrom, dateTo, sortMode]);

  const filtersActive =
    !!searchQuery.trim() ||
    statusFilter !== "all" ||
    docTypeFilter !== "all" ||
    batchFilter !== "all" ||
    collegeFilter !== "all" ||
    !!dateFrom ||
    !!dateTo;

  const resetFilters = () => {
    setSearchQuery("");
    setStatusFilter("all");
    setDocTypeFilter("all");
    setBatchFilter("all");
    setCollegeFilter("all");
    setDateFrom("");
    setDateTo("");
    setSelectedCertIds([]);
  };

  /** Changing a filter clears the selection so hidden rows can never be exported by accident */
  const applyFilter = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setSelectedCertIds([]);
  };

  // Selected rows, in the order shown in the table
  const selectedCertificates = useMemo(() => {
    const selected = new Set(selectedCertIds);
    return filteredCertificates.filter((c) => selected.has(c._id));
  }, [filteredCertificates, selectedCertIds]);

  const allFilteredSelected =
    filteredCertificates.length > 0 && selectedCertificates.length === filteredCertificates.length;

  const toggleSelectAll = () => {
    if (allFilteredSelected) setSelectedCertIds([]);
    else setSelectedCertIds(filteredCertificates.map((c) => c._id));
  };

  const toggleSelectCert = (id: string) => {
    setSelectedCertIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  // ---------------------------------------------------------------------------
  // Export (built in the browser: no serverless response-size limit)
  // ---------------------------------------------------------------------------

  const exportBaseName = () => {
    const parts: string[] = [];
    if (batchFilter === SINGLE_ISSUED) parts.push("Single Issued");
    else if (batchFilter !== "all") parts.push(batchOptions.find((b) => b.id === batchFilter)?.name || "Batch");
    if (collegeFilter !== "all") parts.push(collegeOptions.find((c) => c.name.toLowerCase() === collegeFilter)?.name || "College");
    if (dateFrom || dateTo) parts.push(`${dateFrom || "start"} to ${dateTo || "today"}`);
    if (parts.length === 0) parts.push("Certificates");
    return safeFileSegment(parts.join(" - "), "Certificates", 120);
  };

  const fetchCertificatePdf = async (cert: CertificateItem): Promise<Uint8Array> => {
    let lastError = "";
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(`/api/certificates/${cert._id}/pdf`, { cache: "no-store" });
        if (res.ok) {
          const bytes = new Uint8Array(await res.arrayBuffer());
          if (bytes.length > 0) return bytes;
          lastError = "empty file";
        } else {
          lastError = `HTTP ${res.status}`;
          if (res.status === 404) break;
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : "network error";
      }
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }
    throw new Error(`${cert.certificateNumber} (${cert.studentName}): ${lastError}`);
  };

  /** Download PDFs with limited parallelism, keeping the original order */
  const downloadPdfs = async (certs: CertificateItem[]) => {
    const results: (Uint8Array | null)[] = new Array(certs.length).fill(null);
    const failures: string[] = [];
    let next = 0;
    let done = 0;
    setExportProgress({ done: 0, total: certs.length });

    const worker = async () => {
      while (next < certs.length) {
        const index = next++;
        try {
          results[index] = await fetchCertificatePdf(certs[index]);
        } catch (err) {
          failures.push(err instanceof Error ? err.message : String(err));
        }
        done++;
        setExportProgress({ done, total: certs.length });
      }
    };
    await Promise.all(Array.from({ length: Math.min(5, certs.length) }, worker));
    return { results, failures };
  };

  const handleExport = async (mode: "zip" | "combined_pdf", scope: "selected" | "filtered" = "selected") => {
    const certs = scope === "selected" ? selectedCertificates : filteredCertificates;
    if (certs.length === 0 || exporting) return;
    setExporting(true);

    try {
      const { results, failures } = await downloadPdfs(certs);
      const okCount = results.filter(Boolean).length;
      if (okCount === 0) {
        error(failures[0] || "No certificate PDFs could be downloaded", "Export Failed");
        return;
      }

      const stamp = localDay(new Date().toISOString());
      const baseName = exportBaseName();

      if (mode === "zip") {
        const { zipSync } = await import("fflate");
        const paths = buildExportPaths(
          certs.map((c) => ({
            _id: c._id,
            certificateNumber: c.certificateNumber,
            studentName: c.studentName,
            issuedAt: c.issuedAt,
            createdAt: c.createdAt,
            recipientData: c.recipientData,
            batchName: certBatchName(c, batches) || undefined,
          })),
          exportGroupBy
        );
        const files: Record<string, Uint8Array> = {};
        results.forEach((bytes, i) => {
          if (bytes) files[paths[i]] = bytes;
        });
        if (failures.length > 0) {
          files["_export_errors.txt"] = new TextEncoder().encode(
            `These certificates could not be downloaded:\r\n\r\n${failures.join("\r\n")}\r\n`
          );
        }
        // PDFs are already compressed: store them (level 0) for a fast build
        const zipped = zipSync(files, { level: 0 });
        triggerDownload(new Blob([zipped as Uint8Array<ArrayBuffer>], { type: "application/zip" }), `${baseName}_${stamp}.zip`);
      } else {
        const { PDFDocument } = await import("pdf-lib");
        const merged = await PDFDocument.create();
        for (const bytes of results) {
          if (!bytes) continue;
          try {
            const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
            const pages = await merged.copyPages(src, src.getPageIndices());
            pages.forEach((page) => merged.addPage(page));
          } catch (err) {
            failures.push(err instanceof Error ? err.message : "Unreadable PDF");
          }
        }
        const out = await merged.save();
        triggerDownload(new Blob([out as Uint8Array<ArrayBuffer>], { type: "application/pdf" }), `${baseName}_${stamp}.pdf`);
      }

      if (failures.length > 0) {
        error(
          `${okCount} exported, ${failures.length} failed. ${mode === "zip" ? "See _export_errors.txt inside the ZIP." : failures[0]}`,
          "Export Finished With Errors"
        );
      } else {
        success(`${okCount} certificate(s) exported as ${mode === "zip" ? "ZIP archive" : "combined PDF"}.`, "Export Complete");
      }
    } catch (e) {
      console.error("Export error:", e);
      error(e instanceof Error ? e.message : "Export failed", "Export Error");
    } finally {
      setExporting(false);
      setExportProgress(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Certificate Operations Portal</h1>
          <p className="text-sm text-slate-500 mt-1">Issuance, Preflight Layout Analysis, Library & Export Engine</p>
        </div>

        <div className="flex bg-slate-100 border border-slate-200 p-1 rounded-xl">
          <button
            onClick={() => setActiveTab("library")}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-all ${
              activeTab === "library" ? "bg-sky-600 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Library Archive ({certificates.length})
          </button>
          <button
            onClick={() => setActiveTab("individual")}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-all ${
              activeTab === "individual" ? "bg-sky-600 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Single Entry Form
          </button>
          <button
            onClick={() => setActiveTab("excel")}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-all ${
              activeTab === "excel" ? "bg-sky-600 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Excel Bulk & Preflight
          </button>
        </div>
      </div>

      {/* Tab 1: Library Archive */}
      {activeTab === "library" && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 tracking-tight">Issued Certificates Record</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Manage, search, preview, email and export all credential records
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={fetchData}
                disabled={loadingData}
                className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 shadow-xs px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5"
                title="Refresh certificates list"
              >
                <RefreshCw size={13} className={loadingData ? "animate-spin text-sky-600" : "text-slate-500"} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {/* Filters: search, Excel batch, college, status, date range, sort */}
          <DataToolbar
            search={
              <div className="relative w-full sm:w-64">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => applyFilter(setSearchQuery)(e.target.value)}
                  placeholder="Search student, cert no, college, reg no..."
                  className="w-full bg-white border border-slate-300 text-slate-900 pl-9 pr-3 py-2 text-xs rounded-lg focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100 placeholder:text-slate-400"
                />
              </div>
            }
            filters={
              <div className="flex flex-wrap items-center gap-2">
                <SearchableSelect
                  size="sm"
                  value={batchFilter}
                  onChange={(v) => applyFilter(setBatchFilter)(v)}
                  title="Filter by Excel upload"
                  aria-label="Filter by Excel upload"
                  searchPlaceholder="Search uploads…"
                  className="w-auto max-w-[220px]"
                  options={[
                    { value: "all", label: "All Excel Uploads" },
                    ...batchOptions.map((b) => ({ value: b.id, label: `${b.name} (${b.count})` })),
                    ...(singleIssuedCount > 0 ? [{ value: SINGLE_ISSUED, label: `Single Entry (${singleIssuedCount})` }] : []),
                  ]}
                />
                <SearchableSelect
                  size="sm"
                  value={collegeFilter}
                  onChange={(v) => applyFilter(setCollegeFilter)(v)}
                  title="Filter by school / college"
                  aria-label="Filter by school / college"
                  searchPlaceholder="Search schools / colleges…"
                  className="w-auto max-w-[220px]"
                  options={[
                    { value: "all", label: "All Schools / Colleges" },
                    ...collegeOptions.map((c) => ({ value: c.name.toLowerCase(), label: `${c.name} (${c.count})` })),
                  ]}
                />
                <SearchableSelect
                  size="sm"
                  value={docTypeFilter}
                  onChange={(v) => applyFilter(setDocTypeFilter)(v as "all" | "certificate" | "offer_letter")}
                  aria-label="Document type"
                  className="w-auto"
                  options={[
                    { value: "all", label: "All Documents" },
                    { value: "certificate", label: "Certificates" },
                    { value: "offer_letter", label: "Offer Letters" },
                  ]}
                />
                <SearchableSelect
                  size="sm"
                  value={statusFilter}
                  onChange={(v) => applyFilter(setStatusFilter)(v as "all" | "issued" | "revoked")}
                  aria-label="Status"
                  className="w-auto"
                  options={[
                    { value: "all", label: "All Statuses" },
                    { value: "issued", label: "Active / Issued" },
                    { value: "revoked", label: "Revoked" },
                  ]}
                />
                <div className="flex items-center gap-1.5">
                  <DatePicker value={dateFrom} onChange={(v) => applyFilter(setDateFrom)(v)} max={dateTo || undefined} size="sm" className="w-[138px]" placeholder="From date" aria-label="Issued from" />
                  <span className="text-slate-300">–</span>
                  <DatePicker value={dateTo} onChange={(v) => applyFilter(setDateTo)(v)} min={dateFrom || undefined} size="sm" className="w-[138px]" placeholder="To date" aria-label="Issued to" />
                </div>
                <SearchableSelect
                  size="sm"
                  value={sortMode}
                  onChange={(v) => setSortMode(v as SortMode)}
                  title="Sort"
                  aria-label="Sort"
                  className="w-auto"
                  options={[
                    { value: "newest", label: "Sort: Newest first" },
                    { value: "oldest", label: "Sort: Oldest first" },
                    { value: "name", label: "Sort: Student name A-Z" },
                    { value: "college", label: "Sort: College A-Z" },
                    { value: "number", label: "Sort: Certificate no." },
                  ]}
                />
                {filtersActive && (
                  <button
                    onClick={resetFilters}
                    className="text-xs font-medium text-slate-500 hover:text-rose-600 px-2 py-2 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <X size={12} /> Clear filters
                  </button>
                )}
              </div>
            }
          />

          {/* Selection & export bar */}
          {!loadingData && certificates.length > 0 && (
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
              <div className="text-xs text-slate-600">
                Showing <span className="font-semibold text-slate-900">{filteredCertificates.length}</span> of{" "}
                {certificates.length}
                {selectedCertificates.length > 0 && (
                  <>
                    {" · "}
                    <span className="font-semibold text-sky-700">{selectedCertificates.length} selected</span>
                    <button
                      onClick={() => setSelectedCertIds([])}
                      className="ml-2 text-slate-500 hover:text-slate-800 underline cursor-pointer"
                    >
                      clear
                    </button>
                  </>
                )}
                {selectedCertificates.length === 0 && filteredCertificates.length > 0 && (
                  <span className="text-slate-400"> · tick rows to export a selection, or export everything shown</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1.5 text-xs text-slate-600">
                  <span className="font-medium">ZIP folders:</span>
                  <SearchableSelect
                    size="sm"
                    value={exportGroupBy}
                    onChange={(v) => setExportGroupBy(v as ExportGroupBy)}
                    aria-label="ZIP folders"
                    className="w-auto"
                    options={[
                      { value: "none", label: "No folders" },
                      { value: "batch", label: "By Excel upload" },
                      { value: "college", label: "By school / college" },
                      { value: "date", label: "By issue date" },
                    ]}
                  />
                </label>
                <button
                  onClick={() => handleExport("zip", selectedCertificates.length > 0 ? "selected" : "filtered")}
                  disabled={exporting || deletingBulk || filteredCertificates.length === 0}
                  className="bg-sky-600 hover:bg-sky-500 text-white px-3 py-1.5 rounded-md text-xs font-semibold transition-all flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  <Archive size={13} />
                  {selectedCertificates.length > 0
                    ? `ZIP Selected (${selectedCertificates.length})`
                    : `ZIP All Shown (${filteredCertificates.length})`}
                </button>
                <button
                  onClick={() => handleExport("combined_pdf", selectedCertificates.length > 0 ? "selected" : "filtered")}
                  disabled={exporting || deletingBulk || filteredCertificates.length === 0}
                  className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 px-3 py-1.5 rounded-md text-xs font-semibold transition-all flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  <Download size={13} /> Combined PDF
                </button>
                {selectedCertificates.length > 0 && (
                  <button
                    onClick={handleBulkDelete}
                    disabled={deletingBulk || exporting}
                    className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 hover:border-rose-300 px-3 py-1.5 rounded-md text-xs font-semibold transition-all flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
                    title="Permanently delete selected certificates from Database and Cloudinary"
                  >
                    <Trash2 size={13} className="text-rose-600" />
                    {deletingBulk ? "Deleting..." : `Delete (${selectedCertificates.length})`}
                  </button>
                )}
              </div>
            </div>
          )}

          {exportProgress && (
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-medium text-slate-600">
                <span>
                  {exportProgress.done < exportProgress.total
                    ? `Downloading certificates ${exportProgress.done} / ${exportProgress.total}...`
                    : "Packaging file..."}
                </span>
                <span>{Math.round((exportProgress.done / Math.max(1, exportProgress.total)) * 100)}%</span>
              </div>
              <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-sky-600 transition-all"
                  style={{ width: `${(exportProgress.done / Math.max(1, exportProgress.total)) * 100}%` }}
                />
              </div>
            </div>
          )}

          {loadingData ? (
            <div className="space-y-2 py-2">
              <Skeleton className="h-10 w-full bg-slate-200/80 rounded-lg" />
              <Skeleton className="h-12 w-full bg-slate-200/60 rounded-lg" />
              <Skeleton className="h-12 w-full bg-slate-200/60 rounded-lg" />
              <Skeleton className="h-12 w-full bg-slate-200/60 rounded-lg" />
              <Skeleton className="h-12 w-full bg-slate-200/60 rounded-lg" />
            </div>
          ) : certificates.length === 0 ? (
            <EmptyState
              icon={Award}
              title="No certificates issued yet"
              description="Get started by issuing certificates individually through the Single Entry Form, or batch upload an Excel/CSV spreadsheet."
              action={{
                label: "Issue First Certificate",
                onClick: () => setActiveTab("individual"),
              }}
            />
          ) : filteredCertificates.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No matching certificates"
              description="No certificates match the current search and filters. Reset filters to show all certificates."
              action={{
                label: "Reset Filters",
                onClick: resetFilters,
              }}
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 text-slate-600 font-semibold uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="p-3 w-10">
                      <input
                        type="checkbox"
                        checked={allFilteredSelected}
                        onChange={toggleSelectAll}
                        title={allFilteredSelected ? "Clear selection" : `Select all ${filteredCertificates.length} shown`}
                        className="rounded border-slate-300 bg-white text-sky-600 focus:ring-0 cursor-pointer"
                      />
                    </th>
                    <th className="p-3">Certificate No</th>
                    <th className="p-3">Student Name</th>
                    <th className="p-3">School / College</th>
                    <th className="p-3">Excel Upload</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Issued Date</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {filteredCertificates.map((cert) => {
                    const isRevoked = cert.status === "revoked";
                    const college = certificateCollege(cert);
                    const batchName = certBatchName(cert, batches);
                    const regNo = String(cert.recipientData?.reg_no || "");
                    return (
                      <tr
                        key={cert._id}
                        className={`transition-colors ${selectedCertIds.includes(cert._id) ? "bg-sky-50/60" : "hover:bg-slate-50/80"}`}
                      >
                        <td className="p-3">
                          <input
                            type="checkbox"
                            checked={selectedCertIds.includes(cert._id)}
                            onChange={() => toggleSelectCert(cert._id)}
                            className="rounded border-slate-300 bg-white text-sky-600 focus:ring-0 cursor-pointer"
                          />
                        </td>
                        <td className="p-3 font-mono text-sky-600 font-semibold whitespace-nowrap">
                          {cert.certificateNumber}
                          {cert.documentType === "offer_letter" && (
                            <span className="ml-1.5 rounded-full bg-amber-50 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-amber-700 ring-1 ring-amber-200">
                              Offer
                            </span>
                          )}
                        </td>
                        <td className="p-3">
                          <div className="font-semibold text-slate-900">{cert.studentName}</div>
                          {regNo && <div className="text-[10px] text-slate-400 font-mono">{regNo}</div>}
                        </td>
                        <td className="p-3 max-w-[220px]">
                          {college ? (
                            <button
                              onClick={() => applyFilter(setCollegeFilter)(college.toLowerCase())}
                              title="Show only this college"
                              className="text-left text-slate-700 hover:text-sky-700 hover:underline line-clamp-2 cursor-pointer"
                            >
                              {college}
                            </button>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="p-3 max-w-[200px]">
                          {batchName ? (
                            <button
                              onClick={() => applyFilter(setBatchFilter)(certBatchId(cert))}
                              title="Show only this Excel upload"
                              className="inline-flex items-center gap-1 text-left text-emerald-700 hover:underline cursor-pointer"
                            >
                              <FileSpreadsheet size={12} className="shrink-0" />
                              <span className="line-clamp-2">{batchName}</span>
                            </button>
                          ) : (
                            <span className="text-slate-400">Single entry</span>
                          )}
                        </td>
                        <td className="p-3">
                          <span
                            className={`px-2.5 py-0.5 rounded font-semibold text-[10px] uppercase border ${
                              isRevoked
                                ? "bg-red-50 border-red-200 text-red-700"
                                : "bg-emerald-50 border-emerald-200 text-emerald-700"
                            }`}
                          >
                            {cert.status}
                          </span>
                        </td>
                        <td className="p-3 text-slate-500 whitespace-nowrap">
                          {cert.issuedAt || cert.createdAt
                            ? new Date(cert.issuedAt || cert.createdAt || "").toLocaleDateString("en-IN", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })
                            : "—"}
                        </td>
                        <td className="p-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {/* Inspect · Edit · Preview — one segmented group */}
                            <div className="inline-flex items-center rounded-[10px] border border-slate-200 bg-white p-0.5 shadow-xs">
                              <button
                                onClick={() => setInspectCert(cert)}
                                title="Inspect details, QR and verification link"
                                className={rowSeg}
                              >
                                <Eye size={14} className="text-slate-400 transition-colors group-hover:text-sky-600" /> Inspect
                              </button>
                              <span aria-hidden className="h-4 w-px bg-slate-200" />
                              <button onClick={() => setEditCert(cert)} title="Edit details and regenerate" className={rowSeg}>
                                <Edit3 size={14} className="text-slate-400 transition-colors group-hover:text-sky-600" /> Edit
                              </button>
                              <span aria-hidden className="h-4 w-px bg-slate-200" />
                              <button
                                onClick={() => setPreviewDoc({ id: cert._id, title: cert.studentName, subtitle: cert.certificateNumber })}
                                title="Preview the PDF"
                                className={rowSeg}
                              >
                                <FileText size={14} className="text-sky-600" /> PDF
                              </button>
                            </div>

                            {/* Revoke */}
                            {!isRevoked && (
                              <button
                                onClick={() => handleRevoke(cert._id)}
                                title="Revoke — verification will show REVOKED"
                                className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-amber-200 bg-amber-50 px-2.5 text-[12px] font-medium text-amber-700 transition-colors hover:border-amber-300 hover:bg-amber-100"
                              >
                                <XCircle size={14} /> Revoke
                              </button>
                            )}

                            {/* Delete permanently */}
                            <button
                              onClick={() => handleDelete(cert._id, cert.certificateNumber)}
                              title="Delete permanently"
                              aria-label={`Delete ${cert.certificateNumber}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-slate-200 bg-white text-slate-400 shadow-xs transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Single Entry Form */}
      {activeTab === "individual" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs">
            <h2 className="text-base font-bold text-slate-900 mb-4">Single Certificate Entry Form</h2>
            <form onSubmit={handleIndividualGenerate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">Program Setup</label>
                <SearchableSelect
                  value={selectedSetupId}
                  onChange={setSelectedSetupId}
                  required
                  aria-label="Program setup"
                  placeholder="-- Select Program Setup --"
                  searchPlaceholder="Search setups…"
                  options={setups.map((s) => ({ value: s._id, label: s.name }))}
                />
              </div>

              {getSetupVariables(activeSetup).map((v) => (
                <div key={v.key}>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                    {v.label} {v.required && <span className="text-red-500">*</span>}
                  </label>
                  {v.type === "date" ? (
                    <DatePicker
                      value={dynamicFormData[v.key] || ""}
                      onChange={(val) =>
                        setDynamicFormData({
                          ...dynamicFormData,
                          [v.key]: val,
                        })
                      }
                      placeholder={`Pick ${v.label}`}
                      aria-label={v.label}
                    />
                  ) : (
                    <input
                      type="text"
                      value={dynamicFormData[v.key] || ""}
                      onChange={(e) =>
                        setDynamicFormData({
                          ...dynamicFormData,
                          [v.key]: e.target.value,
                        })
                      }
                      placeholder={`Enter ${v.label}`}
                      required={v.required}
                      className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                    />
                  )}
                </div>
              ))}

              <button
                type="submit"
                disabled={generating}
                className="w-full bg-sky-600 hover:bg-sky-500 text-white font-semibold py-2.5 rounded-lg text-sm transition-all shadow-sm shadow-sky-600/20 disabled:opacity-50 mt-2 cursor-pointer"
              >
                {generating ? "Executing Engine & Uploading..." : "Generate PDF + PNG Certificate"}
              </button>
            </form>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-start items-center space-y-4 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider w-full text-left">
              {generatedResult ? "Generated Certificate Output" : "Live Certificate Template Preview"}
            </h3>

            {!generatedResult ? (
              <div className="w-full flex flex-col items-center space-y-4">
                <div className="p-3 bg-slate-100 rounded-xl border border-slate-200/80 shadow-inner w-full flex justify-center">
                  <div
                    className="relative bg-white rounded-lg overflow-hidden border border-slate-300 shadow-md w-full max-w-[370px] aspect-[595.28/841.89]"
                    style={{
                      backgroundImage: activeSetup?.templateId?.backgroundUrl
                        ? `url("${activeSetup.templateId.backgroundUrl}")`
                        : undefined,
                      backgroundSize: "100% 100%",
                      backgroundRepeat: "no-repeat",
                      backgroundPosition: "center",
                    }}
                  >
                    {!activeSetup?.templateId?.backgroundUrl && (
                      <div className="absolute inset-0 flex items-center justify-center text-center text-slate-500 text-xs p-8 bg-slate-50">
                        Select a Program Setup to view certificate layout preview
                      </div>
                    )}

                    {activeSetup?.templateId?.backgroundUrl && (
                      <div className="absolute inset-0 pointer-events-none" style={{ containerType: "inline-size" }}>
                        {activeSetup.templateId.elements && activeSetup.templateId.elements.length > 0 ? (
                          activeSetup.templateId.elements.map((el, i) => {
                            if (el.hidden) return null;
                            const tWidth = activeSetup.templateId?.width || 595.28;
                            const tHeight = activeSetup.templateId?.height || 841.89;

                            const leftPct = ((el.position?.x || 0) / tWidth) * 100;
                            const topPct = ((el.position?.y || 0) / tHeight) * 100;
                            const widthPct = ((el.position?.width || 100) / tWidth) * 100;
                            const heightPct = ((el.position?.height || 30) / tHeight) * 100;

                            if (el.type === "qr") {
                              return (
                                <div
                                  key={i}
                                  className="absolute flex flex-col items-center justify-center border border-slate-300 bg-white/95 rounded shadow-xs"
                                  style={{
                                    left: `${leftPct}%`,
                                    top: `${topPct}%`,
                                    width: `${widthPct}%`,
                                    height: `${heightPct}%`,
                                  }}
                                >
                                  <QrCode size={20} className="text-slate-900" />
                                  <span className="text-[6px] text-slate-700 font-mono tracking-tighter mt-0.5">VERIFY</span>
                                </div>
                              );
                            }
                            if (el.type !== "text" && el.type !== "variable") return null;

                            // Same text resolution and styling rules as the PDF engine
                            const markup = resolveElementMarkup(el, previewData, (k) => `[${k}]`);
                            const family = (el.style?.fontFamily || "").toLowerCase();
                            const isSerif = /times|serif|georgia|playfair|garamond|tinos/.test(family) && !family.includes("sans");

                            return (
                              <div
                                key={i}
                                className="absolute pointer-events-none flex flex-col justify-center select-none overflow-visible"
                                style={{
                                  left: `${leftPct}%`,
                                  top: `${topPct}%`,
                                  width: `${widthPct}%`,
                                  height: `${heightPct}%`,
                                  textAlign: el.style?.textAlign || "center",
                                  fontFamily: isSerif ? '"Times New Roman", Tinos, serif' : '"Open Sans", Helvetica, Arial, sans-serif',
                                  // Font size in % of the preview width, so it scales exactly like the PDF
                                  fontSize: `${((el.style?.fontSize || 12) / tWidth) * 100}cqw`,
                                  lineHeight: el.style?.lineHeight || 1.25,
                                }}
                              >
                                <div className="w-full">
                                  <RichTextView markup={markup} base={elementBaseStyle(el)} />
                                </div>
                              </div>
                            );
                          })
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center space-y-2">
                            <div className="font-bold text-[#03046e] text-sm bg-white/90 px-3 py-1 rounded shadow">
                              {formatStudentNameWithSalutation(dynamicFormData.student_name || "Rahul Sharma")}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="p-3 bg-sky-50 border border-sky-200 rounded-lg text-xs text-sky-800 w-full text-center">
                  <span className="font-semibold">Live Preview:</span> Inputs format in real-time into the certificate. Click <strong>Generate PDF + PNG Certificate</strong> to build official files.
                </div>
              </div>
            ) : (
              <div className="w-full space-y-4 text-center">
                <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto border border-emerald-200">
                  <CheckCircle size={28} />
                </div>
                <h3 className="text-lg font-bold text-slate-900">Certificate Generated!</h3>
                <p className="font-mono text-sky-600 text-sm font-semibold">{generatedResult.certificateNumber}</p>

                <div className="aspect-[595.28/841.89] max-w-[370px] mx-auto w-full bg-slate-100 rounded-lg overflow-hidden border border-slate-300 p-1 shadow-md">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={generatedResult.pngUrl} alt="Generated preview" className="light-island w-full h-full object-contain bg-white rounded" />
                </div>

                <div className="flex justify-center gap-3 pt-2">
                  <a
                    href={(generatedResult._id || generatedResult.certificateId) ? `/api/certificates/${generatedResult._id || generatedResult.certificateId}/pdf` : (generatedResult.pdfUrl.startsWith("data:") ? "#" : generatedResult.pdfUrl)}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => {
                      if (!(generatedResult._id || generatedResult.certificateId) && generatedResult.pdfUrl?.startsWith("data:")) {
                        e.preventDefault();
                        const arr = generatedResult.pdfUrl.split(",");
                        const mime = arr[0].match(/:(.*?);/)?.[1] || "application/pdf";
                        const bstr = atob(arr[1]);
                        let n = bstr.length;
                        const u8arr = new Uint8Array(n);
                        while (n--) u8arr[n] = bstr.charCodeAt(n);
                        const blob = new Blob([u8arr], { type: mime });
                        const blobUrl = URL.createObjectURL(blob);
                        window.open(blobUrl, "_blank");
                      }
                    }}
                    className="bg-sky-600 hover:bg-sky-500 text-white px-4 py-2 rounded-lg text-xs font-semibold transition-all shadow-xs cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <FileText size={14} /> Open PDF File
                  </a>
                  <a
                    href={(generatedResult._id || generatedResult.certificateId) ? `/api/certificates/${generatedResult._id || generatedResult.certificateId}/png` : (generatedResult.pngUrl.startsWith("data:") ? "#" : generatedResult.pngUrl)}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => {
                      if (!(generatedResult._id || generatedResult.certificateId) && generatedResult.pngUrl?.startsWith("data:")) {
                        e.preventDefault();
                        const arr = generatedResult.pngUrl.split(",");
                        const mime = arr[0].match(/:(.*?);/)?.[1] || "image/png";
                        const bstr = atob(arr[1]);
                        let n = bstr.length;
                        const u8arr = new Uint8Array(n);
                        while (n--) u8arr[n] = bstr.charCodeAt(n);
                        const blob = new Blob([u8arr], { type: mime });
                        const blobUrl = URL.createObjectURL(blob);
                        window.open(blobUrl, "_blank");
                      }
                    }}
                    className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 px-4 py-2 rounded-lg text-xs font-semibold transition-all shadow-xs cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Download size={14} /> Open PNG Image
                  </a>
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setGeneratedResult(null)}
                    className="text-xs text-sky-600 hover:text-sky-700 underline font-medium cursor-pointer"
                  >
                    Back to Live Template Preview
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Excel Bulk Import, Preflight & Retry */}
      {activeTab === "excel" && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 mb-1">Excel / CSV Preflight & Bulk Generator</h2>
              <p className="text-xs text-slate-500">Stepwise client-controlled generation with batch persistence & row retry support</p>
            </div>
            <button
              onClick={downloadSampleExcel}
              type="button"
              className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 shadow-xs px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-2 self-start sm:self-auto"
            >
              <Download size={14} className="text-sky-600" /> Download Sample Excel
            </button>
          </div>

          {bulkErrorMessage && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3">
              <XCircle className="text-red-500 shrink-0 mt-0.5" size={18} />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-red-800">Generation Error</p>
                <p className="text-xs text-red-700 leading-relaxed">{bulkErrorMessage}</p>
              </div>
            </div>
          )}

          {preflightError && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <AlertTriangle className="text-amber-600 shrink-0 mt-0.5" size={18} />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-amber-900">Preflight Notice</p>
                  <p className="text-xs text-amber-700 leading-relaxed">{preflightError}</p>
                </div>
              </div>
              {excelRows.length > 0 && selectedSetupId && (
                <button
                  onClick={() => runPreflightCheck(selectedSetupId, excelRows)}
                  className="bg-amber-100 hover:bg-amber-200 text-amber-800 border border-amber-300 px-3 py-1 rounded-lg text-xs font-semibold shrink-0 transition-colors"
                >
                  Retry Preflight
                </button>
              )}
            </div>
          )}

          {preflightLoading && (
            <div className="p-4 bg-sky-50 border border-sky-200 rounded-xl flex items-center gap-3">
              <RefreshCw className="animate-spin text-sky-600 shrink-0" size={18} />
              <p className="text-xs text-sky-800 font-medium">Analyzing spreadsheet rows against template text bounding boxes...</p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">1. Select Certificate Setup</label>
              <SearchableSelect
                value={selectedSetupId}
                onChange={(v) => {
                  setSelectedSetupId(v);
                  setBatchId(null);
                  setFailedRows([]);
                  if (excelRows.length > 0) runPreflightCheck(v, excelRows);
                }}
                required
                aria-label="Certificate setup"
                placeholder="Select a setup"
                searchPlaceholder="Search setups…"
                options={setups.map((s) => ({ value: s._id, label: s.name }))}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">2. Upload Spreadsheet (.xlsx / .csv)</label>
              <input
                type="file"
                accept=".xlsx, .xls, .csv"
                onChange={handleExcelFileUpload}
                disabled={bulkGenerating}
                className="w-full bg-white border border-slate-300 text-slate-700 rounded-lg px-3 py-2 text-xs file:mr-3 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-sky-600 file:text-white hover:file:bg-sky-500 disabled:opacity-50"
              />
              {excelFileName && excelRows.length > 0 && (
                <p className="mt-1.5 text-[11px] text-slate-500 flex items-center gap-1">
                  <FileSpreadsheet size={12} className="text-emerald-600" />
                  <span className="font-semibold text-slate-700">{excelFileName}</span> · {excelRows.length} rows loaded
                </p>
              )}
            </div>
          </div>

          {preflightSummary && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-4 border-t border-slate-200">
              <div className="bg-slate-50 border border-slate-200 p-3 rounded-lg">
                <span className="text-[10px] text-slate-500 font-semibold uppercase">Total Rows</span>
                <p className="text-xl font-bold text-slate-900">{preflightSummary.total}</p>
              </div>
              <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-lg">
                <span className="text-[10px] text-emerald-700 font-semibold uppercase flex items-center gap-1">
                  <CheckCircle size={12} /> Ready (Fits)
                </span>
                <p className="text-xl font-bold text-emerald-700">{preflightSummary.ready}</p>
              </div>
              <div className="bg-amber-50 border border-amber-200 p-3 rounded-lg">
                <span className="text-[10px] text-amber-700 font-semibold uppercase flex items-center gap-1">
                  <AlertTriangle size={12} /> Will Wrap
                </span>
                <p className="text-xl font-bold text-amber-700">{preflightSummary.wrapped}</p>
              </div>
              <div className="bg-sky-50 border border-sky-200 p-3 rounded-lg">
                <span className="text-[10px] text-sky-700 font-semibold uppercase">Font Reduced</span>
                <p className="text-xl font-bold text-sky-700">{preflightSummary.fontReduced}</p>
              </div>
              <div className="bg-red-50 border border-red-200 p-3 rounded-lg">
                <span className="text-[10px] text-red-700 font-semibold uppercase flex items-center gap-1">
                  <XCircle size={12} /> Overflow Errors
                </span>
                <p className="text-xl font-bold text-red-700">{preflightSummary.errors}</p>
              </div>
            </div>
          )}

          {excelRows.length > 0 && (
            <div className="space-y-4 pt-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <FileSpreadsheet size={18} className="text-sky-600" /> Preflight Analysis Results ({preflightRows.length} Rows)
                </span>

                <div className="flex gap-2">
                  {failedRows.length > 0 && (
                    <button
                      onClick={() => handleBulkGenerate(true)}
                      disabled={bulkGenerating}
                      className="bg-amber-600 hover:bg-amber-500 text-white px-4 py-2 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 shadow-xs"
                    >
                      <RotateCcw size={14} /> Retry {failedRows.length} Failed Rows
                    </button>
                  )}

                  <button
                    onClick={() => handleBulkGenerate(false)}
                    disabled={bulkGenerating || preflightLoading || excelRows.length === 0 || !selectedSetupId}
                    className="bg-sky-600 hover:bg-sky-500 text-white px-5 py-2 rounded-lg text-sm font-semibold transition-all shadow-sm shadow-sky-600/20 disabled:opacity-50 cursor-pointer"
                  >
                    {bulkGenerating ? `Generating... (${bulkProgress}%)` : `Generate ${excelRows.length} Certificates`}
                  </button>
                </div>
              </div>

              {missingFieldCounts.length > 0 && (
                <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-800 rounded-lg px-3 py-2 text-xs">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                  <div>
                    <span className="font-semibold">Some template fields are empty in the spreadsheet:</span>{" "}
                    {missingFieldCounts.map(([field, count]) => `${field.replace(/_/g, " ")} (${count} rows)`).join(", ")}.
                    <span className="block text-amber-700/80 mt-0.5">
                      Check the Excel column headers (e.g. STUDENT NAME, COLLEGE NAME, START DATE) or edit the rows below before generating.
                    </span>
                  </div>
                </div>
              )}

              {bulkGenerating && (
                <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden border border-slate-200">
                  <div className="bg-sky-600 h-full transition-all duration-300" style={{ width: `${bulkProgress}%` }} />
                </div>
              )}

              <div className="max-h-96 overflow-y-auto border border-slate-200 rounded-xl overflow-x-auto shadow-xs">
                <table className="w-full text-left text-xs text-slate-700 min-w-[760px]">
                  <thead className="bg-slate-50 text-slate-600 font-semibold uppercase border-b border-slate-200 sticky top-0 z-10 text-[11px]">
                    <tr>
                      <th className="p-3 w-12 text-center">Row</th>
                      <th className="p-3">Student Name</th>
                      <th className="p-3">Reg. No</th>
                      <th className="p-3">College</th>
                      <th className="p-3">Department</th>
                      <th className="p-3">Domain</th>
                      <th className="p-3">Period</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {preflightRows.map((row, idx) => (
                      <tr key={row.rowNumber} className="hover:bg-slate-50/70 transition-colors">
                        <td className="p-3 text-center font-mono text-slate-400">{row.rowNumber}</td>
                        <td className="p-3 font-semibold text-slate-900 whitespace-nowrap">{row.studentName}</td>
                        <td className="p-3 font-mono text-slate-600 whitespace-nowrap">{row.regNo || "—"}</td>
                        <td className="p-3 text-slate-600 max-w-[170px] truncate" title={row.collegeName}>{row.collegeName || "—"}</td>
                        <td className="p-3 text-slate-600 max-w-[130px] truncate" title={row.dept}>{row.dept || "—"}</td>
                        <td className="p-3 text-slate-700 max-w-[150px] truncate" title={row.domain}>{row.domain || "—"}</td>
                        <td className="p-3 text-slate-500 whitespace-nowrap text-[11px]">
                          {row.startDate && row.endDate ? `${row.startDate} → ${row.endDate}` : (row.startDate || row.endDate || "—")}
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          {row.status === "ready" && <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 text-[10px]">✅ Fits Perfectly</span>}
                          {row.status === "wrapped" && <span className="inline-flex items-center gap-1 text-amber-700 font-semibold bg-amber-50 px-2 py-0.5 rounded border border-amber-200 text-[10px]">⚠ Auto-Wrapped</span>}
                          {row.status === "font_reduced" && <span className="inline-flex items-center gap-1 text-sky-700 font-semibold bg-sky-50 px-2 py-0.5 rounded border border-sky-200 text-[10px]">ℹ Scaled Font</span>}
                          {row.status === "overflow_error" && <span className="inline-flex items-center gap-1 text-slate-700 font-semibold bg-slate-100 px-2 py-0.5 rounded border border-slate-200 text-[10px]">ℹ Auto-Fitted</span>}
                          {row.missingFields && row.missingFields.length > 0 && (
                            <div className="mt-1 text-[10px] font-semibold text-rose-600" title={`Empty in Excel: ${row.missingFields.join(", ")}`}>
                              Missing: {row.missingFields.map((f) => f.replace(/_/g, " ")).join(", ")}
                            </div>
                          )}
                        </td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleStartEditPreflightRow(idx)}
                            className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 px-2.5 py-1 rounded text-[11px] font-medium inline-flex items-center gap-1 shadow-xs transition-colors"
                          >
                            <Edit3 size={11} className="text-sky-600" /> Edit
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal 1: Certificate Dossier & Inspection (Inspired by Daylink) */}
      {inspectCert && (
        <Portal><div className="fixed inset-0 bg-slate-950/45 backdrop-blur-md animate-backdrop-in dark:bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-[20px] max-w-4xl w-full max-h-[92vh] overflow-hidden flex flex-col shadow-2xl ring-1 ring-black/5 dark:ring-[#fff]/10 animate-window-in">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-5 border-b border-slate-200 bg-slate-50/80">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-sky-50 text-sky-600 border border-sky-200 flex items-center justify-center">
                  <ShieldCheck size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Certificate Dossier</h3>
                  <p className="text-xs font-mono text-sky-600 font-medium">{inspectCert.certificateNumber}</p>
                </div>
              </div>
              <button
                onClick={() => setInspectCert(null)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Column: Visual Certificate Preview */}
              <div className="lg:col-span-7 space-y-4">
                <div className="aspect-[1/1.414] bg-slate-100 rounded-xl overflow-hidden border border-slate-200 relative shadow-inner p-2 flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={inspectCert.pngUrl}
                    alt={inspectCert.studentName}
                    className="light-island w-full h-full object-contain rounded bg-white shadow-sm"
                  />
                  <div className="absolute bottom-4 right-4 scale-75 opacity-90 pointer-events-none">
                    <OfficialStamp size={90} color="#002b66" />
                  </div>
                </div>
              </div>

              {/* Right Column: Metadata & Actions */}
              <div className="lg:col-span-5 space-y-5 flex flex-col justify-between">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-500 font-semibold uppercase">Status</span>
                    <span
                      className={`px-2.5 py-0.5 rounded font-semibold text-xs uppercase border ${
                        inspectCert.status === "revoked" ? "bg-red-50 border-red-200 text-red-700" : "bg-emerald-50 border-emerald-200 text-emerald-700"
                      }`}
                    >
                      {inspectCert.status}
                    </span>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
                    <div>
                      <span className="text-slate-500 block text-[11px]">Student Full Name</span>
                      <span className="font-bold text-slate-900 text-sm">{inspectCert.studentName}</span>
                    </div>

                    {Boolean(inspectCert.recipientData?.reg_no) && (
                      <div>
                        <span className="text-slate-500 block text-[11px]">Registration No</span>
                        <span className="font-mono text-slate-700">{String(inspectCert.recipientData?.reg_no)}</span>
                      </div>
                    )}

                    {Boolean(inspectCert.recipientData?.college_name) && (
                      <div>
                        <span className="text-slate-500 block text-[11px]">College / Institute</span>
                        <span className="font-medium text-slate-800">{String(inspectCert.recipientData?.college_name)}</span>
                      </div>
                    )}

                    {Boolean(inspectCert.recipientData?.domain) && (
                      <div>
                        <span className="text-slate-500 block text-[11px]">Project Domain</span>
                        <span className="font-semibold text-sky-700">{String(inspectCert.recipientData?.domain)}</span>
                      </div>
                    )}

                    {Boolean(inspectCert.recipientData?.start_date && inspectCert.recipientData?.end_date) && (
                      <div>
                        <span className="text-slate-500 block text-[11px]">Term Period</span>
                        <span className="font-medium text-slate-700">
                          {String(inspectCert.recipientData?.start_date)} to {String(inspectCert.recipientData?.end_date)}
                        </span>
                      </div>
                    )}

                    <div>
                      <span className="text-slate-500 block text-[11px]">Issued On</span>
                      <span className="text-slate-700">{new Date(inspectCert.issuedAt).toLocaleDateString()}</span>
                    </div>

                    {inspectCert.lastEmailedTo && (
                      <div className="pt-2 border-t border-slate-200">
                        <span className="text-slate-500 block text-[11px]">Email Dispatch</span>
                        <span className="text-emerald-700 font-medium text-[11px] flex items-center gap-1">
                          <Check size={12} /> Dispatched to {inspectCert.lastEmailedTo}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Public Verification Link Copy */}
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                      Public QR Verification Link
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        readOnly
                        value={typeof window !== "undefined" ? getVerificationUrl(inspectCert) : ""}
                        className="flex-1 bg-white border border-slate-300 text-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono select-all focus:outline-none"
                      />
                      <button
                        onClick={() => copyVerificationLink(inspectCert)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1 shrink-0 ${
                          copiedCertId === inspectCert._id
                            ? "bg-emerald-600 text-white"
                            : "bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-xs"
                        }`}
                      >
                        {copiedCertId === inspectCert._id ? <Check size={14} /> : <Copy size={14} />}
                        {copiedCertId === inspectCert._id ? "Copied" : "Copy"}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Primary Action Buttons */}
                <div className="space-y-2 pt-2">

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setPreviewDoc({ id: inspectCert._id, title: inspectCert.studentName, subtitle: inspectCert.certificateNumber })}
                      className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 font-semibold py-2 rounded-lg text-xs text-center transition-all flex items-center justify-center gap-1.5 shadow-xs"
                    >
                      <Eye size={13} /> Preview PDF
                    </button>
                    <a
                      href={typeof window !== "undefined" ? getVerificationUrl(inspectCert) : "#"}
                      target="_blank"
                      rel="noreferrer"
                      className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 font-semibold py-2 rounded-lg text-xs text-center transition-all flex items-center justify-center gap-1.5 shadow-xs"
                    >
                      <ExternalLink size={13} /> Verify Page
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div></Portal>
      )}

      {/* Modal 2: Student Email Dispatch Composer - hidden */}
      {emailModalCert && (
        <Portal><div className="fixed inset-0 bg-slate-950/45 backdrop-blur-md animate-backdrop-in dark:bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-[20px] max-w-lg w-full p-6 space-y-5 shadow-2xl ring-1 ring-black/5 dark:ring-[#fff]/10 animate-window-in">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-sky-50 text-sky-600 border border-sky-200 flex items-center justify-center">
                  <Mail size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Dispatch Certificate Email</h3>
                  <p className="text-xs text-slate-500">Official Softmusk Credential Notification</p>
                </div>
              </div>
              <button
                onClick={() => setEmailModalCert(null)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {emailFeedback && (
              <div
                className={`p-3 rounded-lg text-xs flex items-center gap-2 ${
                  emailFeedback.startsWith("Certificate")
                    ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                    : "bg-red-50 border border-red-200 text-red-800"
                }`}
              >
                {emailFeedback.startsWith("Certificate") ? <Check size={14} /> : <XCircle size={14} />}
                <span>{emailFeedback}</span>
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Student Email Address
                </label>
                <input
                  type="email"
                  value={emailRecipient}
                  onChange={(e) => setEmailRecipient(e.target.value)}
                  placeholder="student@example.com"
                  required
                  className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Email Subject
                </label>
                <div className="w-full bg-slate-50 border border-slate-200 text-slate-700 rounded-lg px-3 py-2 text-xs font-mono">
                  Internship Completion Certificate - {emailModalCert.studentName} | Softmusk Info Pvt. Ltd.
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2 text-xs text-slate-600">
                <span className="font-semibold text-sky-700 block text-[11px] uppercase tracking-wider">Email Summary Contents</span>
                <p>• Formal congratulatory message to <strong>{emailModalCert.studentName}</strong></p>
                <p>• Verified certificate link with cryptographic token</p>
                <p>• Direct Vector PDF download attachment link</p>
                <p>• QR verification instructions for LinkedIn & employer validation</p>
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEmailModalCert(null)}
                className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-2.5 rounded-lg text-xs transition-colors"
              >
                Close
              </button>
              <button
                type="button"
                disabled={sendingEmail || !emailRecipient}
                onClick={handleSendEmail}
                className="flex-1 bg-sky-600 hover:bg-sky-500 text-white font-semibold py-2.5 rounded-lg text-xs transition-all shadow-sm shadow-sky-600/20 flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {sendingEmail ? (
                  <>
                    <RefreshCw className="animate-spin" size={14} /> Dispatching...
                  </>
                ) : (
                  <>
                    <Send size={14} /> Dispatch Email
                  </>
                )}
              </button>
            </div>
          </div>
        </div></Portal>
      )}

      {/* ─── MODAL: EDIT CERTIFICATE (FROM ARCHIVE TABLE) ─── */}
      {editCert && (
        <Portal><div className="fixed inset-0 bg-slate-950/45 backdrop-blur-md animate-backdrop-in dark:bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-[20px] max-w-xl w-full max-h-[92vh] overflow-hidden flex flex-col shadow-2xl ring-1 ring-black/5 dark:ring-[#fff]/10 animate-window-in">
            <div className="flex items-center justify-between p-5 border-b border-slate-200 bg-slate-50/80">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-sky-50 text-sky-600 border border-sky-200 flex items-center justify-center">
                  <Edit3 size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Edit Certificate</h3>
                  <p className="text-xs font-mono text-sky-600 font-medium">{editCert.certificateNumber}</p>
                </div>
              </div>
              <button
                onClick={() => setEditCert(null)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSaveEditCertificate();
              }}
              className="flex-1 overflow-y-auto p-6 space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Student Full Name</label>
                <input
                  type="text"
                  value={editFormData.student_name || ""}
                  onChange={(e) => setEditFormData({ ...editFormData, student_name: e.target.value })}
                  required
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Registration Number</label>
                  <input
                    type="text"
                    value={editFormData.reg_no || ""}
                    onChange={(e) => setEditFormData({ ...editFormData, reg_no: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
                  <input
                    type="text"
                    value={editFormData.dept || ""}
                    onChange={(e) => setEditFormData({ ...editFormData, dept: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">College / Institution</label>
                <input
                  type="text"
                  value={editFormData.college_name || ""}
                  onChange={(e) => setEditFormData({ ...editFormData, college_name: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Project / Domain</label>
                <input
                  type="text"
                  value={editFormData.domain || ""}
                  onChange={(e) => setEditFormData({ ...editFormData, domain: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Start Date
                    {editFormData.start_date && (
                      <span className="ml-2 text-[11px] font-mono font-medium text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded border border-sky-200">
                        {formatCertificateDate(editFormData.start_date)}
                      </span>
                    )}
                  </label>
                  <DatePicker value={toDateInputValue(editFormData.start_date)} onChange={(v) =>
                      setEditFormData({
                        ...editFormData,
                        start_date: v ? formatCertificateDate(v) : "",
                      })} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    End Date
                    {editFormData.end_date && (
                      <span className="ml-2 text-[11px] font-mono font-medium text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded border border-sky-200">
                        {formatCertificateDate(editFormData.end_date)}
                      </span>
                    )}
                  </label>
                  <DatePicker value={toDateInputValue(editFormData.end_date)} onChange={(v) =>
                      setEditFormData({
                        ...editFormData,
                        end_date: v ? formatCertificateDate(v) : "",
                      })} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Certificate Status</label>
                  <SearchableSelect
                    value={editFormData.status || "issued"}
                    onChange={(v) => setEditFormData({ ...editFormData, status: v })}
                    aria-label="Certificate status"
                    options={[
                      { value: "issued", label: "ISSUED (Active & Valid)" },
                      { value: "revoked", label: "REVOKED (Invalidated)" },
                    ]}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Issuance Date
                    {editFormData.issue_date && (
                      <span className="ml-2 text-[11px] font-mono font-medium text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded border border-sky-200">
                        {formatCertificateDate(editFormData.issue_date)}
                      </span>
                    )}
                  </label>
                  <DatePicker value={toDateInputValue(editFormData.issue_date)} onChange={(v) =>
                      setEditFormData({
                        ...editFormData,
                        issue_date: v ? formatCertificateDate(v) : "",
                      })} />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditCert(null)}
                  disabled={editSaving}
                  className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="bg-sky-600 hover:bg-sky-500 text-white px-5 py-2 text-xs font-semibold rounded-lg shadow-sm transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {editSaving ? "Saving & Re-rendering..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div></Portal>
      )}

      {/* ─── MODAL: EDIT PREFLIGHT ROW (BEFORE GENERATION) ─── */}
      {editPreflightIndex !== null && (
        <Portal><div className="fixed inset-0 bg-slate-950/45 backdrop-blur-md animate-backdrop-in dark:bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-[20px] max-w-lg w-full max-h-[90vh] overflow-hidden flex flex-col shadow-2xl ring-1 ring-black/5 dark:ring-[#fff]/10 animate-window-in">
            <div className="flex items-center justify-between p-5 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="text-sky-600" size={20} />
                <h3 className="font-bold text-slate-900 text-sm">Edit Excel Row #{editPreflightIndex + 1}</h3>
              </div>
              <button
                onClick={() => setEditPreflightIndex(null)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSavePreflightRow();
              }}
              className="p-6 space-y-3 overflow-y-auto"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Student Name</label>
                <input
                  type="text"
                  value={editPreflightRowData.student_name || ""}
                  onChange={(e) => setEditPreflightRowData({ ...editPreflightRowData, student_name: e.target.value })}
                  required
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-sky-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Registration No</label>
                  <input
                    type="text"
                    value={editPreflightRowData.reg_no || ""}
                    onChange={(e) => setEditPreflightRowData({ ...editPreflightRowData, reg_no: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
                  <input
                    type="text"
                    value={editPreflightRowData.dept || ""}
                    onChange={(e) => setEditPreflightRowData({ ...editPreflightRowData, dept: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">College Name</label>
                <input
                  type="text"
                  value={editPreflightRowData.college_name || ""}
                  onChange={(e) => setEditPreflightRowData({ ...editPreflightRowData, college_name: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Project / Domain</label>
                <input
                  type="text"
                  value={editPreflightRowData.domain || ""}
                  onChange={(e) => setEditPreflightRowData({ ...editPreflightRowData, domain: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-sky-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Start Date
                    {editPreflightRowData.start_date && (
                      <span className="ml-2 text-[11px] font-mono font-medium text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded border border-sky-200">
                        {formatCertificateDate(editPreflightRowData.start_date)}
                      </span>
                    )}
                  </label>
                  <DatePicker value={toDateInputValue(editPreflightRowData.start_date)} onChange={(v) =>
                      setEditPreflightRowData({
                        ...editPreflightRowData,
                        start_date: v ? formatCertificateDate(v) : "",
                      })} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    End Date
                    {editPreflightRowData.end_date && (
                      <span className="ml-2 text-[11px] font-mono font-medium text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded border border-sky-200">
                        {formatCertificateDate(editPreflightRowData.end_date)}
                      </span>
                    )}
                  </label>
                  <DatePicker value={toDateInputValue(editPreflightRowData.end_date)} onChange={(v) =>
                      setEditPreflightRowData({
                        ...editPreflightRowData,
                        end_date: v ? formatCertificateDate(v) : "",
                      })} />
                </div>
              </div>
              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditPreflightIndex(null)}
                  className="px-3.5 py-1.5 border border-slate-300 text-slate-600 text-xs font-semibold rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-sky-600 hover:bg-sky-500 text-white px-4 py-1.5 text-xs font-semibold rounded-lg shadow-sm"
                >
                  Update Row
                </button>
              </div>
            </form>
          </div>
        </div></Portal>
      )}

      <DocumentPreview doc={previewDoc} onClose={closePreview} />
      <ConfirmDialog
        open={!!confirmState}
        title={confirmState?.title || ""}
        message={<span className="whitespace-pre-line">{confirmState?.message}</span>}
        confirmLabel={confirmState?.confirmLabel}
        tone={confirmState?.tone}
        onConfirm={() => settleConfirm(true)}
        onClose={() => settleConfirm(false)}
      />
    </div>
  );
}
