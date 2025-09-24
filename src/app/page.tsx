"use client";

import { useState, useRef, useCallback, useMemo } from "react";
import {
  CloudUpload,
  FileText,
  FileImage,
  X,
  Loader2,
  Sparkles,
  Download,
  File as FileIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { formatFileSize, cn } from "@/lib/utils";
import { getSuggestedOrder } from "./actions";
import type { SuggestFileReorderingOutput } from "@/ai/flows/suggest-file-reordering";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { AnimatePresence, motion } from "framer-motion";
import { PDFDocument } from 'pdf-lib';

type AppFile = {
  id: string;
  file: File;
};

export default function FileFusionPage() {
  const [files, setFiles] = useState<AppFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isMerging, setIsMerging] = useState(false);
  const [mergedFileUrl, setMergedFileUrl] = useState<string | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState<SuggestFileReorderingOutput | null>(null);
  const [isAiDialogOpen, setIsAiDialogOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const handleFiles = useCallback((incomingFiles: FileList) => {
    const newFiles: AppFile[] = Array.from(incomingFiles)
      .filter((file) => {
        const validTypes = ["application/pdf", "image/jpeg", "image/png"];
        if (!validTypes.includes(file.type)) {
          toast({
            title: "Invalid File Type",
            description: `${file.name} is not a supported file type. Only PDF, JPG, and PNG are allowed.`,
            variant: "destructive",
          });
          return false;
        }
        if (files.some(f => f.file.name === file.name && f.file.size === file.size)) {
            toast({
                title: "Duplicate File",
                description: `${file.name} is already in the list.`,
                variant: "destructive",
            });
            return false;
        }
        return true;
      })
      .map((file) => ({ id: `${file.name}-${file.lastModified}-${Math.random()}`, file }));

    if (newFiles.length > 0) {
      setFiles((prevFiles) => [...prevFiles, ...newFiles]);
    }
  }, [files, toast]);

  const onDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const onDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const onDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const onDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFiles(e.dataTransfer.files);
      e.dataTransfer.clearData();
    }
  };

  const removeFile = (id: string) => {
    setFiles((prevFiles) => prevFiles.filter((f) => f.id !== id));
  };

  const clearAllFiles = () => {
    setFiles([]);
    setMergedFileUrl(null);
  };

  const handleMerge = async () => {
    if (files.length === 0) {
      toast({
        title: "No Files",
        description: "Please upload at least one file to merge.",
        variant: "destructive",
      });
      return;
    }
    setIsMerging(true);
    setMergedFileUrl(null);

    try {
        const mergedPdf = await PDFDocument.create();

        for (const appFile of files) {
            const fileBytes = await appFile.file.arrayBuffer();
            if (appFile.file.type === 'application/pdf') {
                const pdf = await PDFDocument.load(fileBytes);
                const copiedPages = await mergedPdf.copyPages(pdf, pdf.getPageIndices());
                copiedPages.forEach((page) => mergedPdf.addPage(page));
            } else if (appFile.file.type.startsWith('image/')) {
                const image = await (appFile.file.type === 'image/png' ? mergedPdf.embedPng(fileBytes) : mergedPdf.embedJpg(fileBytes));
                const page = mergedPdf.addPage();
                const { width, height } = image.scale(1);
                const pageWidth = page.getWidth();
                const pageHeight = page.getHeight();

                const scale = Math.min(pageWidth / width, pageHeight / height);
                const newWidth = width * scale;
                const newHeight = height * scale;

                page.drawImage(image, {
                    x: (pageWidth - newWidth) / 2,
                    y: (pageHeight - newHeight) / 2,
                    width: newWidth,
                    height: newHeight,
                });
            }
        }

        const mergedPdfBytes = await mergedPdf.save();
        const blob = new Blob([mergedPdfBytes], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        setMergedFileUrl(url);

    } catch (error) {
        console.error("Error merging files:", error);
        toast({
            title: "Merge Error",
            description: "An unexpected error occurred while merging the files. Please try again.",
            variant: "destructive",
        });
    } finally {
        setIsMerging(false);
    }
  };

  const handleSuggestOrder = async () => {
    setIsAiLoading(true);
    try {
      const fileNames = files.map((f) => f.file.name);
      const suggestion = await getSuggestedOrder(fileNames);
      setAiSuggestion(suggestion);
      setIsAiDialogOpen(true);
    } catch (error) {
      toast({
        title: "AI Error",
        description: "Could not get a suggestion. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsAiLoading(false);
    }
  };

  const acceptAiSuggestion = () => {
    if (!aiSuggestion) return;
    const orderedFiles: AppFile[] = [];
    const fileMap = new Map(files.map(f => [f.file.name, f]));
    
    aiSuggestion.orderedFileNames.forEach(name => {
      const file = fileMap.get(name);
      if (file) {
        orderedFiles.push(file);
        fileMap.delete(name);
      }
    });

    orderedFiles.push(...fileMap.values());
    
    setFiles(orderedFiles);
    setIsAiDialogOpen(false);
    setAiSuggestion(null);
    toast({
        title: "Success",
        description: "File order has been updated.",
    });
  };

  const fileIcons = useMemo(() => ({
    "application/pdf": <FileText className="size-6 text-primary" />,
    "image/jpeg": <FileImage className="size-6 text-primary" />,
    "image/png": <FileImage className="size-6 text-primary" />,
    "image/gif": <FileImage className="size-6 text-primary" />,
  }), []);

  const getFileIcon = (fileType: string) => {
    return fileIcons[fileType as keyof typeof fileIcons] || <FileIcon className="size-6 text-primary" />;
  }

  const isMergeComplete = !!mergedFileUrl;

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-[#667eea] to-[#764ba2] p-4 sm:p-6 lg:p-8 flex flex-col items-center justify-center font-body">
      <main className="w-full max-w-4xl">
        <Card className="w-full shadow-2xl overflow-hidden bg-card/80 backdrop-blur-sm">
          <CardHeader className="bg-primary/10 text-center p-6">
            <h1 className="text-3xl md:text-4xl font-bold text-primary font-headline tracking-tight">FileFusion</h1>
            <p className="text-muted-foreground mt-1">Merge PDFs and images in seconds</p>
          </CardHeader>
          <CardContent className="p-6 md:p-8">
            <AnimatePresence mode="wait">
              {isMerging ? (
                <motion.div
                  key="loading"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  className="flex flex-col items-center justify-center space-y-4 py-20"
                >
                  <Loader2 className="size-12 animate-spin text-primary" />
                  <p className="text-lg font-semibold text-primary">Merging your files...</p>
                  <p className="text-muted-foreground">Please wait a moment.</p>
                </motion.div>
              ) : isMergeComplete ? (
                <motion.div
                  key="result"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="text-center py-16"
                >
                  <motion.div initial={{scale:0}} animate={{scale:1, transition: {delay: 0.2, type: 'spring', stiffness: 400, damping: 15}}} className="w-20 h-20 bg-green-500/20 rounded-full mx-auto flex items-center justify-center">
                    <Download className="size-10 text-green-500" />
                  </motion.div>
                  <h2 className="text-2xl font-bold mt-6">Your Files Have Been Merged!</h2>
                  <p className="text-muted-foreground mt-2">Download your merged document now.</p>
                  <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
                     <Button size="lg" className="bg-green-500 hover:bg-green-600 text-white" asChild>
                        <a href={mergedFileUrl!} download={`merged-file-${Date.now()}.pdf`}>
                            <Download className="mr-2" />
                            Download Merged File
                        </a>
                    </Button>
                    <Button size="lg" variant="outline" onClick={clearAllFiles}>
                        Start Over
                    </Button>
                  </div>
                </motion.div>
              ) : (
                <motion.div key="upload">
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    onDragEnter={onDragEnter}
                    onDragLeave={onDragLeave}
                    onDragOver={onDragOver}
                    onDrop={onDrop}
                    className={cn(
                      "relative flex flex-col items-center justify-center p-10 border-2 border-dashed rounded-lg cursor-pointer transition-colors duration-300",
                      isDragging ? "border-primary bg-primary/10" : "border-border hover:border-primary hover:bg-primary/5"
                    )}
                  >
                    <CloudUpload className={cn("size-12 mb-4 transition-colors", isDragging ? 'text-primary' : 'text-muted-foreground')} />
                    <h2 className="text-xl font-semibold">Drag & Drop Files Here</h2>
                    <p className="text-muted-foreground mt-1">or click to browse</p>
                    <p className="text-xs text-muted-foreground mt-4">Supported formats: PDF, JPG, PNG</p>
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept=".pdf,.jpg,.jpeg,.png"
                      className="hidden"
                      onChange={(e) => e.target.files && handleFiles(e.target.files)}
                    />
                  </div>

                  {files.length > 0 && (
                    <div className="mt-8">
                      <h3 className="text-lg font-semibold mb-4 text-center">Uploaded Files</h3>
                        <div className="space-y-3 max-h-60 overflow-y-auto pr-2">
                            <AnimatePresence>
                            {files.map((appFile) => (
                                <motion.div
                                    key={appFile.id}
                                    layout
                                    initial={{ opacity: 0, y: -10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, x: -20 }}
                                    transition={{ duration: 0.2 }}
                                    className="flex items-center p-3 bg-card rounded-md border"
                                >
                                    {getFileIcon(appFile.file.type)}
                                    <div className="ml-4 flex-grow truncate">
                                        <p className="font-medium text-sm truncate">{appFile.file.name}</p>
                                        <p className="text-xs text-muted-foreground">{formatFileSize(appFile.file.size)}</p>
                                    </div>
                                    <Button variant="ghost" size="icon" className="size-8 flex-shrink-0" onClick={() => removeFile(appFile.id)}>
                                        <X className="size-4" />
                                    </Button>
                                </motion.div>
                            ))}
                            </AnimatePresence>
                        </div>
                    </div>
                  )}

                  {files.length > 0 && (
                    <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
                      <Button size="lg" onClick={handleMerge}>
                        Merge {files.length} {files.length > 1 ? "Files" : "File"}
                      </Button>
                      {files.length > 1 && (
                        <Button size="lg" variant="outline" onClick={handleSuggestOrder} disabled={isAiLoading}>
                          {isAiLoading ? (
                            <Loader2 className="mr-2 size-4 animate-spin" />
                          ) : (
                            <Sparkles className="mr-2 size-4" />
                          )}
                          Suggest Order
                        </Button>
                      )}
                      <Button size="lg" variant="secondary" onClick={clearAllFiles}>Clear All</Button>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </CardContent>
        </Card>
        <footer className="text-center mt-8 text-white/80 text-sm">
            <p>© 2024 FileFusion | A lightweight file merging tool</p>
        </footer>
      </main>

      {aiSuggestion && (
        <Dialog open={isAiDialogOpen} onOpenChange={setIsAiDialogOpen}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle className="flex items-center"><Sparkles className="mr-2 size-5 text-primary"/> AI File Order Suggestion</DialogTitle>
                    <DialogDescription>
                        {aiSuggestion.reasoning}
                    </DialogDescription>
                </DialogHeader>
                <div className="my-4 max-h-60 overflow-y-auto pr-2">
                    <p className="font-semibold text-sm mb-2">Suggested Order:</p>
                    <ol className="list-decimal list-inside space-y-2 text-sm">
                        {aiSuggestion.orderedFileNames.map((name, index) => (
                            <li key={index} className="bg-muted p-2 rounded-md">{name}</li>
                        ))}
                    </ol>
                </div>
                <DialogFooter className="sm:justify-end gap-2">
                    <Button type="button" variant="secondary" onClick={() => setIsAiDialogOpen(false)}>
                        Cancel
                    </Button>
                    <Button type="button" onClick={acceptAiSuggestion}>
                        Accept Order
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
