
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
import {
  parseSalesCSV,
  detectPeriodFromFilename,
} from '@/lib/sales-csv-parser';
import {
  PERIOD_TYPE_META,
  UPLOAD_COPY,
  formatCurrency,
} from '@/config/stashcast-config';

const MONTH_OPTIONS = [
  { value: '01', label: 'January' },
  { value: '02', label: 'February' },
  { value: '03', label: 'March' },
  { value: '04', label: 'April' },
  { value: '05', label: 'May' },
  { value: '06', label: 'June' },
  { value: '07', label: 'July' },
  { value: '08', label: 'August' },
  { value: '09', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
];

export default function UploadRecordsPage() {
  const [viewMode, setViewMode] = useState('upload'); // 'upload' | 'records'
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [salesRecords, setSalesRecords] = useState([]);
  const [statusMessage, setStatusMessage] = useState(null); // { type: 'success' | 'error', text: '' }

  // Upload state
  const [files, setFiles] = useState([]);
  const [previewInfo, setPreviewInfo] = useState(null);
  const [periodMode, setPeriodMode] = useState('auto'); // 'auto' | 'daily' | 'monthly' | 'yearly'
  const [selectedYear, setSelectedYear] = useState('');
  const [selectedMonth, setSelectedMonth] = useState('01');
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
            const detectedFromName = detectPeriodFromFilename(file.name);
            const uploadYear = detectedFromName.year
              ? String(detectedFromName.year)
              : selectedYear;

            const parsed = parseSalesCSV(text, {
              fallbackYear: parseInt(uploadYear, 10),
              fallbackMonth:
                periodMode === 'monthly' ? selectedMonth : undefined,
              forcePeriodType:
                periodMode === 'auto' ? undefined : periodMode,
              fileName: file.name,
            });

            if (parsed.rows.length === 0) {
              throw new Error('No valid data rows found in CSV');
            }

            setPreviewInfo({
              rowCount: parsed.rows.length,
              headers: parsed.headers.slice(0, 8),
              totalColumns: parsed.totalColumns,
              periodType: parsed.periodType,
              periodStart: parsed.periodStart,
              periodEnd: parsed.periodEnd,
              uniquePeriodsCount: parsed.uniquePeriodsCount,
              skippedRowsCount: parsed.skippedRowsCount,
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

            // Upload to API
            const response = await fetch('/api/datasets/upload', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                periodType: parsed.periodType,
                year: parseInt(uploadYear, 10),
                fileName: file.name,
                skipDuplicateDates: true,
                data: parsed.rows,
              }),
            });

            const result = await response.json();
            if (!response.ok) {
              throw new Error(result.error || 'Failed to upload records');
            }

            onProgress(file, 100);
            await new Promise((resolve) => setTimeout(resolve, 200));
            onSuccess(file);

            const periodLabel =
              PERIOD_TYPE_META[result.periodType || parsed.periodType]?.label ||
              'Sales';

            if (result.salesInserted === 0 && result.skippedDatesCount > 0) {
              toast.info(`${periodLabel} upload skipped`, {
                description: `${result.skippedDatesCount} duplicate date(s) already exist in the database.`,
              });
            } else {
              const parts = [
                `${result.salesInserted} items recorded`,
                `${result.productsUpserted} new products added`,
              ];
              if (result.skippedDatesCount > 0) {
                parts.push(`${result.skippedDatesCount} duplicate date(s) skipped`);
              }
              toast.success(`${periodLabel} records uploaded!`, {
                description: parts.join(', '),
              });
            }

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
    [selectedYear, selectedMonth, periodMode],
  );

  const onFileReject = React.useCallback((file, message) => {
    toast(message, {
      description: `"${file.name.length > 20 ? `${file.name.slice(0, 20)}...` : file.name}" has been rejected`,
    });
  }, []);

  // Delete an upload batch (and all associated Sales + Sales_List rows)
  const handleDeleteRecord = async (record) => {
    const label = record.file_name || `Year ${record.year}`;
    if (
      !confirm(
        `Are you sure you want to delete "${label}" and all associated sales data?`,
      )
    ) {
      return;
    }

    try {
      const response = await fetch(`/api/datasets/${record.id}`, {
        method: 'DELETE',
      });
      const result = await response.json();
      if (!response.ok) {
        alert(`Failed to delete record: ${result.error || 'Unknown error'}`);
        return;
      }

      setSalesRecords((prev) => prev.filter((d) => d.id !== record.id));
      toast.success(
        `Deleted "${label}" (${result.deletedSalesCount ?? 0} sales period(s) removed)`,
      );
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
                {viewMode === 'upload'
                  ? UPLOAD_COPY.pageTitleUpload
                  : UPLOAD_COPY.pageTitleRecords}
              </h1>
              <Badge variant='outline' className='text-xs font-normal ml-2'>
                {salesRecords.length} {salesRecords.length === 1 ? 'Record' : 'Records'}
              </Badge>
            </div>
            <p className='text-sm text-muted-foreground mt-1'>
              {UPLOAD_COPY.pageSubtitle}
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
                <CardTitle className='text-lg font-semibold'>
                  {UPLOAD_COPY.cardTitle}
                </CardTitle>
                <CardDescription>
                  {UPLOAD_COPY.cardDescription}
                </CardDescription>
              </CardHeader>
              <CardContent className='space-y-6'>
                {/* Period Type & Fallback Year/Month selectors */}
                <div className='flex flex-wrap items-center gap-4'>
                  <div className='flex items-center gap-2'>
                    <label className='text-sm font-medium text-foreground'>
                      Period Format:
                    </label>
                    <select
                      value={periodMode}
                      onChange={(e) => setPeriodMode(e.target.value)}
                      className='px-3 py-1.5 rounded-md border border-border bg-background text-sm text-foreground'
                    >
                      <option value='auto'>Auto-detect</option>
                      <option value='daily'>Daily</option>
                      <option value='monthly'>Monthly</option>
                      <option value='yearly'>Yearly</option>
                    </select>
                  </div>

                  <div className='flex items-center gap-2'>
                    <label className='text-sm font-medium text-foreground'>
                      Fallback Year:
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
                  </div>

                  {periodMode === 'monthly' && (
                    <div className='flex items-center gap-2'>
                      <label className='text-sm font-medium text-foreground'>
                        Fallback Month:
                      </label>
                      <select
                        value={selectedMonth}
                        onChange={(e) => setSelectedMonth(e.target.value)}
                        className='px-3 py-1.5 rounded-md border border-border bg-background text-sm text-foreground'
                      >
                        {MONTH_OPTIONS.map((m) => (
                          <option key={m.value} value={m.value}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <span className='text-xs text-muted-foreground'>
                    (dates inside CSV or filename are used automatically when present)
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
                    <div className='flex flex-wrap items-center justify-between gap-2 font-medium text-foreground'>
                      <span className='flex items-center gap-1.5'>
                        <FileSpreadsheet className='h-4 w-4 text-primary' />
                        Detected: {previewInfo.rowCount.toLocaleString()} items ×{' '}
                        {previewInfo.totalColumns} columns
                      </span>
                      <div className='flex items-center gap-2'>
                        {previewInfo.periodType && (
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${
                              PERIOD_TYPE_META[previewInfo.periodType]?.badgeClass || ''
                            }`}
                          >
                            {PERIOD_TYPE_META[previewInfo.periodType]?.label || previewInfo.periodType}
                          </span>
                        )}
                        {previewInfo.periodStart && (
                          <span className='text-muted-foreground font-normal'>
                            {previewInfo.periodStart === previewInfo.periodEnd
                              ? previewInfo.periodStart
                              : `${previewInfo.periodStart} → ${previewInfo.periodEnd}`}{' '}
                            ({previewInfo.uniquePeriodsCount}{' '}
                            {previewInfo.uniquePeriodsCount === 1 ? 'period' : 'periods'})
                          </span>
                        )}
                      </div>
                    </div>
                    {previewInfo.periodType && (
                      <p className='text-[11px] text-muted-foreground'>
                        {PERIOD_TYPE_META[previewInfo.periodType]?.shortDescription}
                        {previewInfo.skippedRowsCount > 0
                          ? ` (${previewInfo.skippedRowsCount} invalid row(s) skipped)`
                          : ''}
                      </p>
                    )}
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
                  {salesRecords.slice(0, 3).map((ds) => {
                    const pType = ds.period_type || 'yearly';
                    const pMeta = PERIOD_TYPE_META[pType] || PERIOD_TYPE_META.yearly;
                    return (
                      <Card key={ds.id} className='border border-border/60 hover:shadow-sm transition-all'>
                        <CardHeader className='pb-2 pt-4 px-4'>
                          <div className='flex items-start justify-between gap-2'>
                            <CardTitle className='text-sm font-semibold truncate'>
                              {ds.file_name}
                            </CardTitle>
                            <div className='flex items-center gap-1 shrink-0'>
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded-full border font-medium ${pMeta.badgeClass}`}
                              >
                                {pMeta.label}
                              </span>
                              <Badge variant='secondary' className='text-[10px] font-normal'>
                                {ds.year}
                              </Badge>
                            </div>
                          </div>
                          <CardDescription className='text-xs line-clamp-1 mt-0.5'>
                            {ds.item_count} items • Total: {formatCurrency(ds.total_amount)}
                          </CardDescription>
                        </CardHeader>
                        <CardContent className='px-4 pb-3 text-xs text-muted-foreground flex items-center justify-between'>
                          <span>
                            {ds.period_start && ds.period_end
                              ? ds.period_start === ds.period_end
                                ? ds.period_start
                                : `${ds.period_start} → ${ds.period_end}`
                              : `${ds.item_count} product records`}
                          </span>
                          <span className='text-[11px]'>
                            {new Date(ds.created_at).toLocaleDateString()}
                          </span>
                        </CardContent>
                      </Card>
                    );
                  })}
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
                  <h3 className='text-base font-semibold text-foreground'>
                    {UPLOAD_COPY.emptyRecordsTitle}
                  </h3>
                  <p className='text-xs text-muted-foreground'>
                    {UPLOAD_COPY.emptyRecordsDescription}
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
                {salesRecords.map((record) => {
                  const pType = record.period_type || 'yearly';
                  const pMeta = PERIOD_TYPE_META[pType] || PERIOD_TYPE_META.yearly;
                  return (
                    <Card
                      key={record.id}
                      className='border border-border/60 hover:shadow-md transition-shadow relative flex flex-col justify-between'
                    >
                      <CardHeader className='pb-3'>
                        <div className='flex items-start justify-between'>
                          <div className='flex items-center justify-center h-9 w-9 rounded-lg bg-primary/10 text-primary'>
                            <Database className='h-5 w-5' />
                          </div>
                          <div className='flex items-center gap-1.5'>
                            <span
                              className={`text-xs border px-2 py-0.5 rounded-full font-medium ${pMeta.badgeClass}`}
                            >
                              {pMeta.label}
                            </span>
                            <span className='text-xs bg-primary/10 text-primary border border-primary/20 px-2 py-0.5 rounded-full font-medium'>
                              {record.year}
                            </span>
                          </div>
                        </div>
                        <CardTitle className='mt-3 text-base font-semibold'>
                          {record.file_name}
                        </CardTitle>
                        <CardDescription className='line-clamp-2 text-xs'>
                          {record.period_start && record.period_end
                            ? record.period_start === record.period_end
                              ? `Period: ${record.period_start} • ${record.item_count} entries`
                              : `Period: ${record.period_start} → ${record.period_end} • ${record.item_count} entries`
                            : `${pMeta.label} sales data with ${record.item_count} product entries`}
                        </CardDescription>
                      </CardHeader>
                      <CardContent className='pt-0'>
                        <div className='space-y-2 text-xs text-muted-foreground border-t border-border/50 pt-3'>
                          <div className='flex items-center gap-2'>
                            <FileText className='h-3.5 w-3.5 text-muted-foreground' />
                            <span>
                              {record.item_count} items • Total: {formatCurrency(record.total_amount)}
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
                              onClick={() => handleDeleteRecord(record)}
                              className='text-muted-foreground hover:text-destructive hover:bg-destructive/10'
                            >
                              <Trash2 className='h-3.5 w-3.5 mr-1' />
                              Delete
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </PageContainer>
  );
}
