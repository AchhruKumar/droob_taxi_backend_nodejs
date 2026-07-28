// utils/pdfGenerator.js
const pdf = require('html-pdf-node');
const path = require('path');
const fs = require('fs');

/**
 * Generates both Customer and Merchant Invoices as PDF Buffers or local files
 */
const createOrderInvoices = async (order, finance) => {
  // Format dates cleanly like the sample invoice: 22-Aug-2025
  const formattedDate = new Date(order.createdAt || Date.now()).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).replace(/ /g, '-');

  const options = { 
    format: 'A4', 
    margin: { top: '20px', bottom: '20px', left: '20px', right: '20px' } 
  };

  // --- HTML Template for Customer Invoice ---
  const customerHtml = `
    <html>
    <head>
      <style>
        body { font-family: Arial, sans-serif; color: #000; padding: 20px; }
        .invoice-box { max-width: 450px; margin: auto; border: 4px solid #000; padding: 20px; position: relative; }
        .header { text-align: center; line-height: 1.4; }
        .header h2 { margin: 0; font-size: 22px; font-weight: bold; }
        .header p { margin: 2px 0; font-size: 16px; }
        .meta-table { width: 100%; margin: 20px 0; font-size: 14px; }
        .meta-table td { padding: 3px 0; }
        .section-title { font-weight: bold; font-size: 15px; margin: 15px 0 6px 0; }
        .data-table { width: 100%; border-collapse: collapse; font-size: 14px; }
        .data-table th, .data-table td { border: 1px solid #000; padding: 6px; text-align: left; }
        .data-table th { background-color: #fff; }
        ul { list-style-type: disc; padding-left: 15px; font-size: 14px; margin: 15px 0; }
        ul li { margin-bottom: 4px; }
        .total-row { font-size: 24px; font-weight: bold; margin-top: 20px; border-top: 1px dashed #000; padding-top: 10px; }
        .red-text { color: #e53e3e; font-weight: bold; }
      </style>
    </head>
    <body>
      <div class="invoice-box">
        <div class="header">
          <h2>Sample Customer Invoice</h2>
          <p>DROOBNA Delivery</p>
        </div>
        <table class="meta-table">
          <tr>
            <td style="width: 20%"><strong>Order #:</strong></td><td style="width: 35%">${order.orderId}</td>
            <td style="width: 15%"><strong>Date:</strong></td><td>${formattedDate}</td>
          </tr>
          <tr>
            <td><strong>Customer:</strong></td><td>${order.customerName}</td>
            <td><strong>Merchant:</strong></td><td>${order.merchantName}</td>
          </tr>
        </table>
        
        <div class="section-title">Items</div>
        <table class="data-table">
          <tr><th>Item</th><th style="width: 10%">Qty</th><th style="text-align: right;">Unit Price (VAT incl.)</th></tr>
          ${order.items.map(item => `
            <tr>
              <td>${item.name}</td>
              <td>${item.quantity}</td>
              <td style="text-align: right;">${parseFloat(item.unitPrice).toFixed(2)}</td>
            </tr>
          `).join('')}
          <tr>
            <td colspan="2"><strong>Subtotal (VAT incl.):</strong></td>
            <td style="text-align: right;"><strong>${finance.amount.toFixed(2)}</strong></td>
          </tr>
        </table>

        <div class="section-title">VAT Breakdown</div>
        <table class="data-table">
          <tr><td>Net items before VAT:</td><td style="text-align: right;">${finance.netValueBeforeVat.toFixed(2)}</td></tr>
          <tr><td>VAT on items:</td><td style="text-align: right;">${(finance.amount - finance.netValueBeforeVat).toFixed(2)}</td></tr>
          <tr><td><strong>Grand</strong></td><td style="text-align: right;"><strong>${finance.amount.toFixed(2)}</strong></td></tr>
        </table>

        <ul>
          <li><strong>items</strong> before VAT: <span style="float: right;">${finance.netValueBeforeVat.toFixed(2)} SAR</span></li>
          <li><strong>VAT</strong> on items: <span style="float: right;">${(finance.amount - finance.netValueBeforeVat).toFixed(2)} SAR</span></li>
          <li><strong>Delivery Fee:</strong> <span style="float: right;">${finance.delivery.toFixed(2)} SAR</span></li>
        </ul>

        <div class="total-row">• Total: <span style="float: right;" class="red-text">${finance.finalAmount.toFixed(0)} SAR</span></div>
      </div>
    </body>
    </html>
  `;

  // --- HTML Template for Merchant Invoice ---
  const merchantHtml = `
    <html>
    <head>
      <style>
        body { font-family: Arial, sans-serif; color: #000; padding: 20px; }
        .invoice-box { max-width: 450px; margin: auto; border: 4px solid #000; padding: 20px; }
        .header { text-align: center; line-height: 1.4; }
        .header h2 { margin: 0; font-size: 22px; font-weight: bold; }
        .header p { margin: 2px 0; font-size: 16px; }
        .meta-table { width: 100%; margin: 20px 0; font-size: 14px; }
        .meta-table td { padding: 3px 0; }
        .section-title { font-weight: bold; font-size: 16px; margin: 15px 0 6px 0; }
        .data-table { width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 15px; }
        .data-table td { border: 1px solid #aaa; padding: 8px; }
        .vat-callout { color: #e53e3e; font-weight: bold; margin: 15px 0; font-size: 15px; }
        ul { list-style-type: disc; padding-left: 15px; font-size: 14px; margin: 15px 0; line-height: 1.6; }
        .total-row { font-size: 24px; font-weight: bold; margin-top: 15px; border-top: 1px dashed #000; padding-top: 10px; }
      </style>
    </head>
    <body>
      <div class="invoice-box">
        <div class="header">
          <h2>Sample Merchant Invoice</h2>
          <p>DROOBNA Delivery</p>
        </div>
        <table class="meta-table">
          <tr>
            <td style="width: 20%"><strong>Order #:</strong></td><td style="width: 35%">${order.orderId}</td>
            <td style="width: 15%"><strong>Date:</strong></td><td>${formattedDate}</td>
          </tr>
          <tr>
            <td><strong>Merchant:</strong></td><td>${order.merchantName}</td>
            <td></td><td>${order.merchantName}</td>
          </tr>
        </table>

        <div class="vat-callout">Order including VAT : &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; ${finance.amount.toFixed(0)} SAR</div>

        <div class="section-title">Settlements</div>
        <table class="data-table" style="width: 100%;">
          <tr><td><strong>Net before VAT</strong></td><td style="text-align: right;">${finance.netValueBeforeVat.toFixed(2)}</td></tr>
          <tr><td>Commission ${(finance.commissionScale * 100).toFixed(0)}%</td><td style="text-align: right;">${(finance.netValueBeforeVat * finance.commissionScale).toFixed(2)}</td></tr>
          <tr><td>Fixed Fee</td><td style="text-align: right;">3.00</td></tr>
          <tr>
            <td><strong>VAT on (${(finance.netValueBeforeVat * finance.commissionScale).toFixed(2)} + 3.00)</strong></td>
            <td style="text-align: right;">${(finance.adminFees - (finance.netValueBeforeVat * finance.commissionScale) - 3.0).toFixed(2)}</td>
          </tr>
          <tr><td><strong>Total Deduction:</strong></td><td style="text-align: right;"><strong>${finance.adminFees.toFixed(2)}</strong></td></tr>
        </table>

        <div class="section-title">Revenue Breakdown</div>
        <table class="data-table" style="width: 100%;">
          <tr><td>Commission:</td><td style="text-align: right;">${(finance.netValueBeforeVat * finance.commissionScale).toFixed(2)} SAR</td></tr>
          <tr><td>Fixed fee:</td><td style="text-align: right;">3.00 SAR</td></tr>
          <tr><td>VAT on commission + fee:</td><td style="text-align: right;">${(finance.adminFees - (finance.netValueBeforeVat * finance.commissionScale) - 3.0).toFixed(2)} SAR</td></tr>
          <tr style="font-weight: bold;"><td>Total:</td><td style="text-align: right;">${finance.adminFees.toFixed(2)} SAR</td></tr>
        </table>

        <ul>
          <li>captain payout ${finance.captainEarning.toFixed(2)} SAR</li>
          <li><strong>Order - Total deductions</strong> <span style="float: right;">25 - ${finance.adminFees.toFixed(2)} = 19.75</span></li>
        </ul>

        <div class="total-row">• Total: <span style="float: right;">19.75 SAR</span></div>
      </div>
    </body>
    </html>
  `;

  // Render raw HTML configurations directly into file buffers
  const customerBuffer = await pdf.generatePdf({ content: customerHtml }, options);
  const merchantBuffer = await pdf.generatePdf({ content: merchantHtml }, options);

  return { customerBuffer, merchantBuffer };
};

module.exports = { createOrderInvoices };