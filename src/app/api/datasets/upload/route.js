import { NextResponse } from 'next/server';
import { supabase } from '@/supabaseClient';

export async function POST(request) {
  try {
    const { year, data } = await request.json();

    console.log('[upload] Received upload request:', { year, rowCount: data?.length });

    if (!year || !data || data.length === 0) {
      return NextResponse.json({ error: 'Missing required fields (year and data)' }, { status: 400 });
    }

    let productsUpserted = 0;
    let salesInserted = 0;

    // Create one Sales record for this yearly upload
    const { data: salesRecord, error: salesError } = await supabase
      .from('Sales')
      .insert({
        sale_date: `${year}-12-31`,       // End of year as the date
        salesman_id: null,                 // No salesman for CSV uploads
        total_amount: data.reduce((sum, row) => sum + (parseFloat(row.amount) || 0), 0),
      })
      .select()
      .single();

    if (salesError) {
      console.error('[upload] Error creating Sales record:', salesError);
      return NextResponse.json({ error: salesError.message || 'Failed to create sales record' }, { status: 500 });
    }

    // Process each CSV row
    for (const row of data) {
      const stockCode = String(row.stock_code || '').trim();
      const description = String(row.description || '').trim();
      const quantity = parseInt(row.sales_qty) || 0;
      const unitPrice = parseFloat(row.unit_price) || 0;
      const amount = parseFloat(row.amount) || 0;

      if (!stockCode || !description) continue;

      // Upsert Product: insert if new stock_code, update price if exists
      const { data: existingProduct } = await supabase
        .from('Product')
        .select('product_id')
        .eq('stock_code', stockCode)
        .maybeSingle();

      let productId;

      if (existingProduct) {
        // Update the product price
        productId = existingProduct.product_id;
        await supabase
          .from('Product')
          .update({ product_price: unitPrice })
          .eq('product_id', productId);
      } else {
        // Insert new product
        const { data: newProduct, error: productError } = await supabase
          .from('Product')
          .insert({
            stock_code: stockCode,
            product_name: description,
            product_price: unitPrice,
            cost_price: 0,
            current_stock: 0,
            reorder_level: 0,
            category_id: null,
          })
          .select('product_id')
          .single();

        if (productError) {
          console.error('[upload] Error inserting product:', productError, { stockCode, description });
          continue; // Skip this row but continue with others
        }
        productId = newProduct.product_id;
        productsUpserted++;
      }

      // Insert Sales_List row
      const { error: salesListError } = await supabase
        .from('Sales_List')
        .insert({
          sales_id: salesRecord.sales_id,
          product_id: productId,
          quantity_sold: quantity,
          subtotal: amount,
        });

      if (salesListError) {
        console.error('[upload] Error inserting sales list:', salesListError);
        continue;
      }
      salesInserted++;
    }

    // Log this upload as a single entry in upload_log
    const totalAmount = data.reduce((sum, row) => sum + (parseFloat(row.amount) || 0), 0);
    await supabase.from('upload_log').insert({
      file_name: `${year} Sales Record`,
      year: parseInt(year),
      item_count: salesInserted,
      total_amount: totalAmount,
      sales_id: salesRecord.sales_id,
    });

    return NextResponse.json({
      success: true,
      salesId: salesRecord.sales_id,
      productsUpserted,
      salesInserted,
    });
  } catch (error) {
    console.error('[upload] Upload error:', error);
    return NextResponse.json({ error: error?.message || 'Internal server error' }, { status: 500 });
  }
}
