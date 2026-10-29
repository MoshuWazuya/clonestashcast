import { NextResponse } from 'next/server';
import { supabase } from '@/supabaseClient';

export async function POST(request) {
  try {
    const { name, description, category, source, sourceUrl, data } = await request.json();

    console.log('[upload] Received upload request:', { name, category, rowCount: data?.length });

    if (!name || !category || !data || data.length === 0) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Insert dataset metadata
    const { data: dataset, error: datasetError } = await supabase
      .from('datasets')
      .insert({
        name,
        description,
        source: source || 'CSV Upload',
        source_url: sourceUrl || null,
        category,
        row_count: data.length,
        column_count: Object.keys(data[0] || {}).length,
      })
      .select()
      .single();

    if (datasetError) {
      console.error('[upload] Error creating dataset:', datasetError);
      return NextResponse.json({ error: datasetError.message || 'Failed to create dataset' }, { status: 500 });
    }

    // Insert column metadata
    const columns = Object.keys(data[0] || {}).map((key) => {
      const sampleValue = data[0][key];
      const columnType = typeof sampleValue === 'number' ? 'number' : sampleValue instanceof Date ? 'date' : 'text';

      return {
        dataset_id: dataset.id,
        column_name: key,
        column_type: columnType,
        is_metric: columnType === 'number',
        is_dimension: columnType === 'text',
      };
    });

    if (columns.length > 0) {
      const { error: columnsError } = await supabase.from('dataset_columns').insert(columns);
      if (columnsError) {
        console.error('[upload] Error creating columns:', columnsError);
      }
    }

    // Clean and serialize data
    const rows = data.map((row) => ({
      dataset_id: dataset.id,
      data: JSON.parse(JSON.stringify(row)),
    }));

    // Insert in batches of 100 rows
    const batchSize = 100;
    for (let i = 0; i < rows.length; i += batchSize) {
      const batch = rows.slice(i, i + batchSize);
      const { error: rowsError } = await supabase.from('dataset_rows').insert(batch);

      if (rowsError) {
        console.error('[upload] Error inserting batch:', rowsError);
        return NextResponse.json({ error: `Failed to insert data at row ${i}: ${rowsError.message}` }, { status: 500 });
      }
    }

    return NextResponse.json({ success: true, datasetId: dataset.id });
  } catch (error) {
    console.error('[upload] Upload error:', error);
    return NextResponse.json({ error: error?.message || 'Internal server error' }, { status: 500 });
  }
}
