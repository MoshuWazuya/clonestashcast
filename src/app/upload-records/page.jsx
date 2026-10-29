'use client';

import React, { useState, useEffect, useRef } from 'react';
import PageContainer from '@/components/layout/page-container';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/supabaseClient';
import {
  Upload,
  Link as LinkIcon,
  Loader2,
  Database,
  FileText,
  Calendar,
  AlertCircle,
  CheckCircle2,
  Plus,
  Trash2,
  FileSpreadsheet,
  RefreshCw
} from 'lucide-react';

const CATEGORIES = ['Food','Drinks','Finance','Customer Service','Operations','Healthcare','Education','Other'];

export default function UploadRecordsPage() {
  const [viewMode, setViewMode] = useState('upload'); // 'upload' | 'datasets'
  const [uploadMethod, setUploadMethod] = useState('file'); // 'file' | 'url'
  const [loading, setLoading] = useState(false);
  const [loadingDatasets, setLoadingDatasets] = useState(false);
  const [datasets, setDatasets] = useState([]);
  const [statusMessage, setStatusMessage] = useState(null); // { type: 'success' | 'error', text: '' }

  // Form State
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Food');
  const [source, setSource] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [file, setFile] = useState(null);
  const [previewInfo, setPreviewInfo] = useState(null); // { rowCount, headers }

  const fileInputRef = useRef(null);

  // Fetch datasets from Supabase
  const fetchDatasets = async () => {
    try {
      setLoadingDatasets(true);
      const { data, error } = await supabase
        .from('datasets')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching datasets:', error);
      } else {
        setDatasets(data || []);
      }
    } catch (err) {
      console.error('Fetch datasets error:', err);
    } finally {
      setLoadingDatasets(false);
    }
  };

  useEffect(() => {
    fetchDatasets();
  }, []);

  // Parse CSV text helper
  const parseCSV = (csvText) => {
    const lines = csvText.split('\n').filter((line) => line.trim());
    if (lines.length < 2) {
      throw new Error('CSV must contain at least a header row and one data row.');
    }
    const headers = lines[0].split(',').map((h) => h.trim().replace(/^["']|["']$/g, ''));

    const rows = lines.slice(1).map((line) => {
      const values = line.split(',').map((v) => v.trim().replace(/^["']|["']$/g, ''));
      const row = {};
      headers.forEach((header, index) => {
        const val = values[index] ?? '';
        row[header] = isNaN(Number(val)) || val === '' ? val : Number(val);
      });
      return row;
    });

    return { headers, rows };
  };

  // Handle local file selection and quick preview
  const handleFileChange = async (e) => {
    const selectedFile = e.target.files?.[0] || null;
    setFile(selectedFile);
    setStatusMessage(null);

    if (selectedFile) {
      try {
        const text = await selectedFile.text();
        const { headers, rows } = parseCSV(text);
        setPreviewInfo({
          rowCount: rows.length,
          headers: headers.slice(0, 8),
          totalColumns: headers.length
        });
        if (!name) {
          setName(selectedFile.name.replace(/\.[^/.]+$/, ''));
        }
      } catch (err) {
        setPreviewInfo(null);
      }
    } else {
      setPreviewInfo(null);
    }
  };

  // Submit Handler: File Upload
  const handleFileUpload = async (e) => {
    e.preventDefault();
    setStatusMessage(null);
    setLoading(true);

    try {
      if (!file) {
        throw new Error('Please select a CSV file');
      }

      const text = await file.text();
      const { rows } = parseCSV(text);

      const response = await fetch('/api/datasets/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          description,
          category,
          source: source || 'CSV Upload',
          sourceUrl: '',
          data: rows
        })
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Failed to upload dataset');
      }

      setStatusMessage({
        type: 'success',
        text: `Dataset "${name}" with ${rows.length.toLocaleString()} rows successfully uploaded!`
      });

      // Reset form
      setName('');
      setDescription('');
      setSource('');
      setFile(null);
      setPreviewInfo(null);
      if (fileInputRef.current) fileInputRef.current.value = '';

      fetchDatasets();
    } catch (err) {
      console.error('Upload error:', err);
      setStatusMessage({
        type: 'error',
        text: err.message || 'An unexpected error occurred during upload'
      });
    } finally {
      setLoading(false);
    }
  };

  

  // Delete dataset handler
  const handleDeleteDataset = async (id, datasetName) => {
    if (!confirm(`Are you sure you want to delete "${datasetName}"?`)) return;

    try {
      const { error } = await supabase.from('datasets').delete().eq('id', id);
      if (error) {
        alert(`Failed to delete: ${error.message}`);
      } else {
        setDatasets((prev) => prev.filter((d) => d.id !== id));
      }
    } catch (err) {
      alert(`Delete error: ${err.message}`);
    }
  };

  return (
    <PageContainer>
      <div className='font-sans flex flex-1 flex-col gap-6 max-w-5xl mx-auto w-full'>
        {/* Navigation & Header Bar */}
        <div className='flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4'>
          <div>
            <div className='flex items-center gap-2'>
              <h1 className='text-2xl sm:text-3xl font-bold tracking-tight text-foreground'>
                {viewMode === 'upload' ? 'Upload Records' : 'Manage Datasets'}
              </h1>
              <Badge variant='outline' className='text-xs font-normal ml-2'>
                {datasets.length} {datasets.length === 1 ? 'Dataset' : 'Datasets'}
              </Badge>
            </div>
            <p className='text-sm text-muted-foreground mt-1'>
              Upload CSV files and manage analytical datasets.
            </p>
          </div>

          <div className='flex items-center gap-2'>
            {viewMode === 'upload' ? (
              <Button
                variant='outline'
                size='sm'
                onClick={() => setViewMode('datasets')}
                className='gap-2 text-xs'
              >
                <Database className='h-4 w-4' />
                View Datasets ({datasets.length})
              </Button>
            ) : (
              <Button
                size='sm'
                onClick={() => setViewMode('upload')}
                className='gap-2 text-xs'
              >
                <Plus className='h-4 w-4' />
                Upload New Dataset
              </Button>
            )}
            <Button
              variant='ghost'
              size='icon-sm'
              onClick={fetchDatasets}
              title='Refresh Datasets'
              disabled={loadingDatasets}
            >
              <RefreshCw className={`h-4 w-4 ${loadingDatasets ? 'animate-spin' : ''}`} />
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
                <CardTitle className='text-lg font-semibold'>Upload New Dataset</CardTitle>
                <CardDescription>
                  Upload a CSV file or paste data from Kaggle, APIs, or any public web source.
                </CardDescription>
              </CardHeader>
              <CardContent className='space-y-6'>
                {/* Method Switcher Tabs */}
                <div className='bg-muted p-1 rounded-xl text-muted-foreground text-sm font-medium'>
                  <button
                    type='button'
                    onClick={() => {
                      setUploadMethod('file');
                      setStatusMessage(null);
                    }}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg transition-all w-full ${
                      uploadMethod === 'file'
                        ? 'bg-background text-foreground shadow-sm font-semibold'
                        : 'hover:text-foreground'
                    }`}
                  >
                    <Upload className='h-4 w-4' />
                    Upload File
                  </button>
                </div>

                {/* FILE UPLOAD */}
                {uploadMethod === 'file' && (
                  <form onSubmit={handleFileUpload} className='space-y-4'>
                    <div className='space-y-1.5'>
                      <Label htmlFor='dataset-name'>Dataset Name *</Label>
                      <Input
                        id='dataset-name'
                        placeholder='e.g., Sales Kedai Jun 2026'
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                      />
                    </div>

                    <div className='space-y-1.5'>
                      <Label htmlFor='dataset-description'>Description</Label>
                      <Textarea
                        id='dataset-description'
                        placeholder='Brief description of the dataset contents...'
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        rows={3}
                      />
                    </div>

                    <div className='space-y-1.5'>
                      <Label htmlFor='dataset-category'>Category *</Label>
                      <select
                        id='dataset-category'
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className='flex h-8 w-full rounded-2xl border border-input/60 bg-input/50 px-3 py-1 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/30 text-foreground dark:bg-muted/40'
                        required
                      >
                        {CATEGORIES.map((cat) => (
                          <option key={cat} value={cat} className='bg-popover text-foreground'>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className='space-y-1.5 pt-1'>
                      <Label htmlFor='dataset-file'>CSV File *</Label>
                      <div className='flex items-center gap-3'>
                        <Input
                          id='dataset-file'
                          ref={fileInputRef}
                          type='file'
                          accept='.csv'
                          onChange={handleFileChange}
                          required
                          className='cursor-pointer file:cursor-pointer'
                        />
                      </div>
                      <p className='text-xs text-muted-foreground'>
                        Upload a structured .csv file with column headers in the first row.
                      </p>
                    </div>

                    {/* Detected CSV summary preview */}
                    {previewInfo && (
                      <div className='p-3.5 rounded-xl border border-border/60 bg-muted/30 text-xs space-y-2'>
                        <div className='flex items-center justify-between font-medium text-foreground'>
                          <span className='flex items-center gap-1.5'>
                            <FileSpreadsheet className='h-4 w-4 text-emerald-500' />
                            Detected: {previewInfo.rowCount.toLocaleString()} rows ×{' '}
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

                    <Button type='submit' disabled={loading} className='w-full h-9 mt-2'>
                      {loading ? (
                        <>
                          <Loader2 className='mr-2 h-4 w-4 animate-spin' />
                          Uploading & Processing Data...
                        </>
                      ) : (
                        <>
                          <Upload className='mr-2 h-4 w-4' />
                          Upload Dataset
                        </>
                      )}
                    </Button>
                  </form>
                )}

                {/* URL IMPORT*/}
                {uploadMethod === 'url' && (
                  <form onSubmit={handleUrlImport} className='space-y-4'>
                    <div className='space-y-1.5'>
                      <Label htmlFor='dataset-name-url'>Dataset Name *</Label>
                      <Input
                        id='dataset-name-url'
                        placeholder='e.g., Sales Kedai Jun 2026'
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                      />
                    </div>

                    <div className='space-y-1.5'>
                      <Label htmlFor='dataset-description-url'>Description</Label>
                      <Textarea
                        id='dataset-description-url'
                        placeholder='Brief description of the dataset...'
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        rows={3}
                      />
                    </div>

                    <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
                      <div className='space-y-1.5'>
                        <Label htmlFor='dataset-category-url'>Category *</Label>
                        <select
                          id='dataset-category-url'
                          value={category}
                          onChange={(e) => setCategory(e.target.value)}
                          className='flex h-8 w-full rounded-2xl border border-input/60 bg-input/50 px-3 py-1 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/30 text-foreground dark:bg-muted/40'
                          required
                        >
                          {CATEGORIES.map((cat) => (
                            <option key={cat} value={cat} className='bg-popover text-foreground'>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className='space-y-1.5'>
                        <Label htmlFor='dataset-source-url'>Source (Optional)</Label>
                        <Input
                          id='dataset-source-url'
                          placeholder='e.g., Kaggle, GitHub'
                          value={source}
                          onChange={(e) => setSource(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className='space-y-1.5 pt-1'>
                      <Label htmlFor='dataset-url'>Dataset URL *</Label>
                      <Input
                        id='dataset-url'
                        type='url'
                        placeholder='https://raw.githubusercontent.com/.../data.csv'
                        value={sourceUrl}
                        onChange={(e) => setSourceUrl(e.target.value)}
                        required
                      />
                      <p className='text-xs text-muted-foreground'>
                        Enter a direct link to a CSV file (e.g., raw GitHub CSV, Kaggle dataset export, or API).
                      </p>
                    </div>

                    <Button type='submit' disabled={loading} className='w-full h-9 mt-2'>
                      {loading ? (
                        <>
                          <Loader2 className='mr-2 h-4 w-4 animate-spin' />
                          Importing from URL...
                        </>
                      ) : (
                        <>
                          <LinkIcon className='mr-2 h-4 w-4' />
                          Import Dataset
                        </>
                      )}
                    </Button>
                  </form>
                )}
              </CardContent>
            </Card>

            {/* Recent Uploads quick preview strip */}
            {datasets.length > 0 && (
              <div className='space-y-3'>
                <div className='flex items-center justify-between'>
                  <h3 className='text-sm font-semibold text-foreground flex items-center gap-2'>
                    <Database className='h-4 w-4 text-emerald-500' />
                    Recently Uploaded Datasets
                  </h3>
                  <button
                    onClick={() => setViewMode('datasets')}
                    className='text-xs text-emerald-500 hover:underline'
                  >
                    View all ({datasets.length})
                  </button>
                </div>

                <div className='grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5'>
                  {datasets.slice(0, 3).map((ds) => (
                    <Card key={ds.id} className='border border-border/60 hover:shadow-sm transition-all'>
                      <CardHeader className='pb-2 pt-4 px-4'>
                        <div className='flex items-start justify-between gap-2'>
                          <CardTitle className='text-sm font-semibold truncate'>
                            {ds.name}
                          </CardTitle>
                          <Badge variant='secondary' className='text-[10px] shrink-0 font-normal'>
                            {ds.category}
                          </Badge>
                        </div>
                        {ds.description && (
                          <CardDescription className='text-xs line-clamp-1 mt-0.5'>
                            {ds.description}
                          </CardDescription>
                        )}
                      </CardHeader>
                      <CardContent className='px-4 pb-3 text-xs text-muted-foreground flex items-center justify-between'>
                        <span>
                          {ds.row_count?.toLocaleString() || 0} rows × {ds.column_count || 0} cols
                        </span>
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

       
        {/* DATASETS DIRECTORY / BROWSE VIEW */}
        
        {viewMode === 'datasets' && (
          <div className='space-y-4'>
            {datasets.length === 0 ? (
              <Card className='p-12 text-center border-dashed border-2'>
                <div className='flex flex-col items-center justify-center space-y-3 max-w-sm mx-auto'>
                  <div className='flex items-center justify-center h-12 w-12 rounded-full bg-muted'>
                    <Database className='h-6 w-6 text-muted-foreground' />
                  </div>
                  <h3 className='text-base font-semibold text-foreground'>No datasets yet</h3>
                  <p className='text-xs text-muted-foreground'>
                    Get started by uploading your first CSV file or importing from a web source.
                  </p>
                  <Button
                    size='sm'
                    onClick={() => setViewMode('upload')}
                    className='gap-2 text-xs mt-2'
                  >
                    <Plus className='h-4 w-4' />
                    Upload Your First Dataset
                  </Button>
                </div>
              </Card>
            ) : (
              <div className='grid gap-4 md:grid-cols-2 lg:grid-cols-3'>
                {datasets.map((dataset) => (
                  <Card
                    key={dataset.id}
                    className='border border-border/60 hover:shadow-md transition-shadow relative flex flex-col justify-between'
                  >
                    <CardHeader className='pb-3'>
                      <div className='flex items-start justify-between'>
                        <div className='flex items-center justify-center h-9 w-9 rounded-lg bg-emerald-500/10 text-emerald-500'>
                          <Database className='h-5 w-5' />
                        </div>
                        <span className='text-xs bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded-full font-medium'>
                          {dataset.category}
                        </span>
                      </div>
                      <CardTitle className='mt-3 text-base font-semibold'>
                        {dataset.name}
                      </CardTitle>
                      <CardDescription className='line-clamp-2 text-xs'>
                        {dataset.description || 'No description provided.'}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className='pt-0'>
                      <div className='space-y-2 text-xs text-muted-foreground border-t border-border/50 pt-3'>
                        <div className='flex items-center gap-2'>
                          <FileText className='h-3.5 w-3.5 text-muted-foreground' />
                          <span>
                            {dataset.row_count?.toLocaleString()} rows × {dataset.column_count} columns
                          </span>
                        </div>
                        <div className='flex items-center gap-2'>
                          <Calendar className='h-3.5 w-3.5 text-muted-foreground' />
                          <span>{new Date(dataset.created_at).toLocaleDateString()}</span>
                        </div>
                        {dataset.source && (
                          <div className='text-[11px] bg-muted px-2 py-0.5 rounded inline-block truncate max-w-full'>
                            Source: {dataset.source}
                          </div>
                        )}
                        <div className='flex items-center justify-end pt-2 gap-1'>
                          <Button
                            variant='ghost'
                            size='xs'
                            onClick={() => handleDeleteDataset(dataset.id, dataset.name)}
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
