'use client';

import React, { useState, useEffect } from 'react';
import PageContainer from '@/components/layout/page-container';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/supabaseClient';
import { toast, Toaster } from 'sonner';
import {Upload,X,Database,FileText,Calendar,AlertCircle,CheckCircle2,Plus,Trash2,FileSpreadsheet,RefreshCw
} from 'lucide-react';
import {
  FileUpload,
  FileUploadDropzone,
  FileUploadItem,
  FileUploadItemDelete,
  FileUploadItemMetadata,
  FileUploadItemPreview,
  FileUploadItemProgress,
  FileUploadList,
  FileUploadTrigger,
} from '@/components/ui/file-upload';

export default function UploadRecordsPage() {
  const [viewMode, setViewMode] = useState('upload'); // 'upload' | 'records'
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [salesRecords, setSalesRecords] = useState([]);
  const [statusMessage, setStatusMessage] = useState(null); // { type: 'success' | 'error', text: '' }

  // Upload state
  const [files, setFiles] = useState([]);
  const [previewInfo, setPreviewInfo] = useState(null); // { rowCount, headers, totalColumns }
  const [selectedYear, setSelectedYear] = useState('');
  const [currentYear, setCurrentYear] = useState(2025);

  // Set the year on the client only (avoids Next.js prerender instability with new Date())
  useEffect(() => {
    const year = new Date().getFullYear();
    setCurrentYear(year);
    setSelectedYear(year.toString());
  }, []);

  // Fetch upload logs from Supabase (one entry per CSV upload)
  const fetchSalesRecords = async () => {
    try {
      setLoadingRecords(true);
      const { data, error } = await supabase
        .from('upload_log')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching upload logs:', error);
      } else {
        setSalesRecords(data || []);
      }
    } catch (err) {
      console.error('Fetch upload logs error:', err);
    } finally {
      setLoadingRecords(false);
    }
  };

  useEffect(() => {
    fetchSalesRecords();
  }, []);

  // Parse CSV text helper — handles your format:
  // NO.,STOCK CODE,DESCRIPTION,SALES QTY ,U'PRICE,AMOUNT
  const parseCSV = (csvText) => {
    const lines = csvText.split('\n').filter((line) => line.trim());
    if (lines.length < 2) {
      throw new Error('CSV must contain at least a header row and one data row.');
    }

    // Normalize headers
    const rawHeaders = lines[0].split(',').map((h) => h.trim().replace(/^["']|["']$/g, ''));

    const rows = [];
    for (let i = 1; i < lines.length; i++) {
      // Handle commas inside quoted fields (e.g., "MEN"" BIORE...")
      const values = [];
      let current = '';
      let inQuotes = false;
      for (const char of lines[i]) {
        if (char === '"') {
          inQuotes = !inQuotes;
        } else if (char === ',' && !inQuotes) {
          values.push(current.trim().replace(/^["']|["']$/g, ''));
          current = '';
        } else {
          current += char;
        }
      }
      values.push(current.trim().replace(/^["']|["']$/g, ''));

      // Map to our expected fields by position:
      // 0=NO., 1=STOCK CODE, 2=DESCRIPTION, 3=SALES QTY, 4=U'PRICE, 5=AMOUNT
      if (values.length >= 6) {
        const stockCode = values[1]?.trim();
        const description = values[2]?.trim();
        const salesQty = values[3]?.trim();
        const unitPrice = values[4]?.trim();
        const amount = values[5]?.trim();

        if (stockCode && description) {
          rows.push({
            stock_code: stockCode,
            description: description,
            sales_qty: salesQty,
            unit_price: unitPrice,
            amount: amount,
          });
        }
      }
    }

    return { headers: rawHeaders, rows };
  };

  // Direct upload handler
  const onUpload = React.useCallback(
    async (uploadedFiles, { onProgress, onSuccess, onError }) => {
      try {
        const uploadPromises = uploadedFiles.map(async (file) => {
          try {
            if (!file.name.toLowerCase().endsWith('.csv')) {
              throw new Error('Only .csv files are supported');
            }

            const text = await file.text();
            const { headers, rows } = parseCSV(text);

            if (rows.length === 0) {
              throw new Error('No valid data rows found in CSV');
            }

            setPreviewInfo({
              rowCount: rows.length,
              headers: headers.slice(0, 8),
              totalColumns: headers.length,
            });

            // Simulate progress chunks
            const totalChunks = 10;
            let uploadedChunks = 0;
            for (let i = 0; i < totalChunks; i++) {
              await new Promise((resolve) =>
                setTimeout(resolve, Math.random() * 80 + 40),
              );
              uploadedChunks++;
              const progress = (uploadedChunks / totalChunks) * 85;
              onProgress(file, progress);
            }

            // Try to auto-detect year from filename (e.g., "2025 Cleaned.csv")
            const yearMatch = file.name.match(/(20\d{2})/);
            const uploadYear = yearMatch ? yearMatch[1] : selectedYear;

            // Upload to API
            const response = await fetch('/api/datasets/upload', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                year: parseInt(uploadYear),
                data: rows,
              }),
            });

            const result = await response.json();
            if (!response.ok) {
              throw new Error(result.error || 'Failed to upload records');
            }

            onProgress(file, 100);
            await new Promise((resolve) => setTimeout(resolve, 200));
            onSuccess(file);

            toast.success(`Year ${uploadYear} records uploaded!`, {
              description: `${result.salesInserted} items recorded, ${result.productsUpserted} new products added`,
            });

            fetchSalesRecords();
          } catch (error) {
            console.error('Upload error:', error);
            onError(
              file,
              error instanceof Error ? error : new Error('Upload failed'),
            );
            toast.error(error.message || 'Upload failed');
          }
        });

        await Promise.all(uploadPromises);
      } catch (error) {
        console.error('Unexpected error during upload:', error);
      }
    },
    [selectedYear],
  );

  const onFileReject = React.useCallback((file, message) => {
    toast(message, {
      description: `"${file.name.length > 20 ? `${file.name.slice(0, 20)}...` : file.name}" has been rejected`,
    });
  }, []);

  // Delete an upload record (and its associated Sales + Sales_List data)
  const handleDeleteRecord = async (uploadId, salesId, year) => {
    if (!confirm(`Are you sure you want to delete the Year ${year} sales record and all associated sales data?`)) return;

    try {
      let targetSalesId = salesId;

      // If salesId is not stored in upload_log, find it by year date
      if (!targetSalesId) {
        const { data: foundSales } = await supabase
          .from('Sales')
          .select('sales_id')
          .eq('sale_date', `${year}-12-31`)
          .maybeSingle();
        if (foundSales) {
          targetSalesId = foundSales.sales_id;
        }
      }

      // Delete Sales_List entries first (or cascaded)
      if (targetSalesId) {
        const { error: listErr } = await supabase
          .from('Sales_List')
          .delete()
          .eq('sales_id', targetSalesId);
        if (listErr) console.warn('Sales_List delete note:', listErr.message);

        const { error: salesErr } = await supabase
          .from('Sales')
          .delete()
          .eq('sales_id', targetSalesId);
        if (salesErr) {
          console.error('Error deleting Sales record:', salesErr);
          alert(`Failed to delete Sales entry: ${salesErr.message}`);
          return;
        }
      }

      // Delete the upload log entry
      const { error: logErr } = await supabase.from('upload_log').delete().eq('id', uploadId);
      if (logErr) {
        alert(`Failed to delete upload log: ${logErr.message}`);
        return;
      }

      setSalesRecords((prev) => prev.filter((d) => d.id !== uploadId));
      toast.success(`Year ${year} record and sales data deleted successfully`);
    } catch (err) {
      console.error('Delete error:', err);
      alert(`Delete error: ${err.message}`);
    }
  };

  return (
    <PageContainer>
      <Toaster richColors position="top-right" />
      <div className='font-sans flex flex-1 flex-col gap-6 max-w-5xl mx-auto w-full'>
        {/* Navigation & Header Bar */}
        <div className='flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4'>
          <div>
            <div className='flex items-center gap-2'>
              <h1 className='text-2xl sm:text-3xl font-bold tracking-tight text-foreground'>
                {viewMode === 'upload' ? 'Upload Records' : 'Sales Records'}
              </h1>
              <Badge variant='outline' className='text-xs font-normal ml-2'>
                {salesRecords.length} {salesRecords.length === 1 ? 'Record' : 'Records'}
              </Badge>
            </div>
            <p className='text-sm text-muted-foreground mt-1'>
              Upload yearly sales CSV files into your inventory system.
            </p>
          </div>

          <div className='flex items-center gap-2'>
            {viewMode === 'upload' ? (
              <Button
                variant='outline'
                size='sm'
                onClick={() => setViewMode('records')}
                className='gap-2 text-xs'
              >
                <Database className='h-4 w-4' />
                View Records ({salesRecords.length})
              </Button>
            ) : (
              <Button
                size='sm'
                onClick={() => setViewMode('upload')}
                className='gap-2 text-xs'
              >
                <Plus className='h-4 w-4' />
                Upload New Record
              </Button>
            )}
            <Button
              variant='ghost'
              size='icon-sm'
              onClick={fetchSalesRecords}
              title='Refresh Records'
              disabled={loadingRecords}
            >
              <RefreshCw className={`h-4 w-4 ${loadingRecords ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </div>

        {/* Global Feedback Banner */}
        {statusMessage && (
          <div
            className={`flex items-start gap-3 p-4 rounded-xl border text-sm transition-all ${
              statusMessage.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                : 'bg-destructive/10 border-destructive/30 text-destructive'
            }`}
          >
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className='h-5 w-5 shrink-0 mt-0.5' />
            ) : (
              <AlertCircle className='h-5 w-5 shrink-0 mt-0.5' />
            )}
            <div className='flex-1 font-medium'>{statusMessage.text}</div>
            <button
              onClick={() => setStatusMessage(null)}
              className='text-xs opacity-70 hover:opacity-100'
            >
              Dismiss
            </button>
          </div>
        )}

        {/* ==================================================================== */}
        {/* VIEW 1: UPLOAD FORM VIEW                                            */}
        {/* ==================================================================== */}
        {viewMode === 'upload' && (
          <div className='space-y-6'>
            <Card className='border border-border/70 shadow-sm'>
              <CardHeader className='pb-4'>
                <CardTitle className='text-lg font-semibold'>Upload Sales Records</CardTitle>
                <CardDescription>
                  Upload a yearly sales CSV file (format: NO., STOCK CODE, DESCRIPTION, SALES QTY, U&apos;PRICE, AMOUNT)
                </CardDescription>
              </CardHeader>
              <CardContent className='space-y-6'>
                {/* Year selector */}
                <div className='flex items-center gap-3'>
                  <label className='text-sm font-medium text-foreground'>
                    Sales Year:
                  </label>
                  <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(e.target.value)}
                    className='px-3 py-1.5 rounded-md border border-border bg-background text-sm text-foreground'
                  >
                    {Array.from({ length: 10 }, (_, i) => {
                      const y = currentYear - i;
                      return <option key={y} value={y}>{y}</option>;
                    })}
                  </select>
                  <span className='text-xs text-muted-foreground'>
                    (auto-detected from filename if possible)
                  </span>
                </div>

                <FileUpload
                  value={files}
                  onValueChange={(newFiles) => {
                    setFiles(newFiles);
                    if (!newFiles || newFiles.length === 0) {
                      setPreviewInfo(null);
                    }
                  }}
                  onUpload={onUpload}
                  onFileReject={onFileReject}
                  maxFiles={2}
                  accept='.csv,text/csv'
                  className='w-full'
                  multiple
                >
                  <FileUploadDropzone className='w-full min-h-[180px]'>
                    <div className='flex flex-col items-center gap-1 text-center'>
                      <div className='flex items-center justify-center rounded-full border border-border/70 p-2.5 bg-muted/30'>
                        <Upload className='size-6 text-muted-foreground' />
                      </div>
                      <p className='text-sm font-medium'>Drag & drop CSV files here</p>
                      <p className='text-xs text-muted-foreground'>
                        Or click to browse (max 2 files)
                      </p>
                    </div>
                    <FileUploadTrigger
                      render={(props) => (
                        <Button
                          variant='outline'
                          size='sm'
                          className='mt-2 w-fit'
                          {...props}
                        >
                          Browse files
                        </Button>
                      )}
                    />
                  </FileUploadDropzone>
                  <FileUploadList>
                    {files.map((file, index) => (
                      <FileUploadItem key={index} value={file} className='flex-col'>
                        <div className='flex w-full items-center gap-2'>
                          <FileUploadItemPreview />
                          <FileUploadItemMetadata />
                          <FileUploadItemDelete
                            render={(props) => (
                              <Button
                                variant='ghost'
                                size='icon'
                                className='size-7'
                                {...props}
                              >
                                <X className='size-4' />
                              </Button>
                            )}
                          />
                        </div>
                        <FileUploadItemProgress />
                      </FileUploadItem>
                    ))}
                  </FileUploadList>
                </FileUpload>

                {/* Detected CSV summary preview */}
                {previewInfo && (
                  <div className='p-3.5 rounded-xl border border-border/60 bg-muted/30 text-xs space-y-2'>
                    <div className='flex items-center justify-between font-medium text-foreground'>
                      <span className='flex items-center gap-1.5'>
                        <FileSpreadsheet className='h-4 w-4 text-primary' />
                        Detected: {previewInfo.rowCount.toLocaleString()} items ×{' '}
                        {previewInfo.totalColumns} columns
                      </span>
                      <span className='text-muted-foreground'>Headers preview</span>
                    </div>
                    <div className='flex flex-wrap gap-1.5'>
                      {previewInfo.headers.map((h, i) => (
                        <span
                          key={i}
                          className='px-2 py-0.5 rounded-md bg-background border border-border/60 text-muted-foreground font-mono text-[11px]'
                        >
                          {h}
                        </span>
                      ))}
                      {previewInfo.totalColumns > previewInfo.headers.length && (
                        <span className='px-1.5 py-0.5 text-muted-foreground'>
                          +{previewInfo.totalColumns - previewInfo.headers.length} more
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Recent Uploads quick preview strip */}
            {salesRecords.length > 0 && (
              <div className='space-y-3'>
                <div className='flex items-center justify-between'>
                  <h3 className='text-sm font-semibold text-foreground flex items-center gap-2'>
                    <Database className='h-4 w-4 text-primary' />
                    Recent Sales Records
                  </h3>
                  <button
                    onClick={() => setViewMode('records')}
                    className='text-xs text-primary hover:underline'
                  >
                    View all ({salesRecords.length})
                  </button>
                </div>

                <div className='grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5'>
                  {salesRecords.slice(0, 3).map((ds) => (
                    <Card key={ds.id} className='border border-border/60 hover:shadow-sm transition-all'>
                      <CardHeader className='pb-2 pt-4 px-4'>
                        <div className='flex items-start justify-between gap-2'>
                          <CardTitle className='text-sm font-semibold truncate'>
                            {ds.file_name}
                          </CardTitle>
                          <Badge variant='secondary' className='text-[10px] shrink-0 font-normal'>
                            {ds.year}
                          </Badge>
                        </div>
                        <CardDescription className='text-xs line-clamp-1 mt-0.5'>
                          {ds.item_count} items • Total: ${ds.total_amount?.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </CardDescription>
                      </CardHeader>
                      <CardContent className='px-4 pb-3 text-xs text-muted-foreground flex items-center justify-between'>
                        <span>{ds.item_count} product records</span>
                        <span className='text-[11px]'>
                          {new Date(ds.created_at).toLocaleDateString()}
                        </span>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================================================================== */}
        {/* VIEW 2: SALES RECORDS BROWSE VIEW                                   */}
        {/* ==================================================================== */}
        {viewMode === 'records' && (
          <div className='space-y-4'>
            {salesRecords.length === 0 ? (
              <Card className='p-12 text-center border-dashed border-2'>
                <div className='flex flex-col items-center justify-center space-y-3 max-w-sm mx-auto'>
                  <div className='flex items-center justify-center h-12 w-12 rounded-full bg-muted'>
                    <Database className='h-6 w-6 text-muted-foreground' />
                  </div>
                  <h3 className='text-base font-semibold text-foreground'>No records yet</h3>
                  <p className='text-xs text-muted-foreground'>
                    Get started by uploading your first yearly sales CSV file.
                  </p>
                  <Button
                    size='sm'
                    onClick={() => setViewMode('upload')}
                    className='gap-2 text-xs mt-2'
                  >
                    <Plus className='h-4 w-4' />
                    Upload Your First Record
                  </Button>
                </div>
              </Card>
            ) : (
              <div className='grid gap-4 md:grid-cols-2 lg:grid-cols-3'>
                {salesRecords.map((record) => (
                  <Card
                    key={record.id}
                    className='border border-border/60 hover:shadow-md transition-shadow relative flex flex-col justify-between'
                  >
                    <CardHeader className='pb-3'>
                      <div className='flex items-start justify-between'>
                        <div className='flex items-center justify-center h-9 w-9 rounded-lg bg-primary/10 text-primary'>
                          <Database className='h-5 w-5' />
                        </div>
                        <span className='text-xs bg-primary/10 text-primary border border-primary/20 px-2 py-0.5 rounded-full font-medium'>
                          {record.year}
                        </span>
                      </div>
                      <CardTitle className='mt-3 text-base font-semibold'>
                        {record.file_name}
                      </CardTitle>
                      <CardDescription className='line-clamp-2 text-xs'>
                        Annual sales data with {record.item_count} product entries
                      </CardDescription>
                    </CardHeader>
                    <CardContent className='pt-0'>
                      <div className='space-y-2 text-xs text-muted-foreground border-t border-border/50 pt-3'>
                        <div className='flex items-center gap-2'>
                          <FileText className='h-3.5 w-3.5 text-muted-foreground' />
                          <span>
                            {record.item_count} items • Total: ${record.total_amount?.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                        <div className='flex items-center gap-2'>
                          <Calendar className='h-3.5 w-3.5 text-muted-foreground' />
                          <span>Uploaded: {new Date(record.created_at).toLocaleDateString()}</span>
                        </div>
                        <div className='flex items-center justify-end pt-2 gap-1'>
                          <Button
                            variant='ghost'
                            size='xs'
                            onClick={() => handleDeleteRecord(record.id, record.sales_id, record.year)}
                            className='text-muted-foreground hover:text-destructive hover:bg-destructive/10'
                          >
                            <Trash2 className='h-3.5 w-3.5 mr-1' />
                            Delete
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </PageContainer>
  );
}
