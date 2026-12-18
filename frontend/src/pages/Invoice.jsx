import React, { useState, useEffect, useRef } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { FiPrinter, FiArrowLeft, FiShare2, FiEdit2, FiCopy, FiCheck, FiX, FiDownload, FiPhone } from 'react-icons/fi';
import { FaWhatsapp } from 'react-icons/fa';
import { format } from 'date-fns';
import QRCode from 'qrcode';
import { preloadReceiptLogo, renderReceiptPngBlob } from '../utils/receiptCanvas';

const PORTFOLIO_QR = QRCode.create('https://azanasghar.me', { errorCorrectionLevel: 'M' });
const PORTFOLIO_QR_SIZE = PORTFOLIO_QR.modules.size;
const PORTFOLIO_QR_PATH = (() => {
  const data = PORTFOLIO_QR.modules.data;
  let d = '';
  for (let r = 0; r < PORTFOLIO_QR_SIZE; r++) {
    for (let c = 0; c < PORTFOLIO_QR_SIZE; c++) {
      if (data[r * PORTFOLIO_QR_SIZE + c]) {
        d += `M${c},${r}h1v1h-1z`;
      }
    }
  }
  return d;
})();

const GoldDivider = () => (
  <div className="flex items-center justify-center my-3.5 px-1">
    <div
      className="flex-1 h-px"
      style={{
        background: 'linear-gradient(90deg, rgba(212,175,55,0.04) 0%, rgba(212,175,55,0.65) 100%)',
      }}
    />
    <div
      className="mx-2.5 w-1.5 h-1.5 rotate-45 shrink-0"
      style={{ backgroundColor: '#d4af37' }}
    />
    <div
      className="flex-1 h-px"
      style={{
        background: 'linear-gradient(90deg, rgba(212,175,55,0.65) 0%, rgba(212,175,55,0.04) 100%)',
      }}
    />
  </div>
);

const Invoice = () => {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  // Determine if it's a sale or purchase invoice based on the URL path
  const isSale = location.pathname.includes('/sale/');

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isSharing, setIsSharing] = useState(false);
  const [previewImage, setPreviewImage] = useState(null);
  const [previewBlob, setPreviewBlob] = useState(null);
  const [copied, setCopied] = useState(false);

  const preRenderedRef = useRef({ key: null, blob: null, url: null, promise: null });

  // Preload logo immediately on mount
  useEffect(() => {
    preloadReceiptLogo();
  }, []);

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      try {
        const endpoint = isSale ? `/sales/${id}` : `/purchases/${id}`;
        const response = await api.get(endpoint);
        if (!ignore) setData(response.data.data);
      } catch (err) {
        if (!ignore) {
          console.error(err);
          alert('Failed to load invoice details.');
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    };
    load();
    return () => {
      ignore = true;
    };
  }, [id, isSale]);

  const rawPartyName = data ? (isSale ? data.customerId?.name : data.supplierId?.name) : null;
  const isGenericParty = !rawPartyName ||
    rawPartyName.trim().toLowerCase() === 'walk-in' ||
    rawPartyName.trim().toLowerCase() === 'cash / walk-in' ||
    rawPartyName.trim().toLowerCase() === 'general supplier' ||
    rawPartyName.trim().toLowerCase() === 'unnamed customer' ||
    rawPartyName.trim().toLowerCase() === 'unnamed supplier';

  const partyName = isGenericParty ? null : rawPartyName;
  const partyPhone = data ? (isSale ? data.customerId?.phone : data.supplierId?.phone) : null;
  const partyAddress = data ? (isSale ? data.customerId?.address : data.supplierId?.address) : null;
  const invoiceNumber = data ? (isSale ? data.invoiceNumber : data.purchaseNumber) : '';

  // Pre-render the ultra-fast PNG receipt in the background as soon as invoice data arrives
  useEffect(() => {
    if (!data) return;
    const cacheKey = `${data._id}-${data.updatedAt || ''}-${data.status}-${data.paid}`;
    if (preRenderedRef.current.key === cacheKey) return;

    let cancelled = false;
    const promise = renderReceiptPngBlob({
      data,
      isSale,
      invoiceNumber,
      partyName,
      partyPhone,
      partyAddress,
    })
      .then((blob) => {
        if (cancelled) return null;
        if (preRenderedRef.current.url) {
          URL.revokeObjectURL(preRenderedRef.current.url);
        }
        const url = URL.createObjectURL(blob);
        preRenderedRef.current = { key: cacheKey, blob, url, promise: null };
        return { blob, url };
      })
      .catch(() => null);

    preRenderedRef.current = { key: cacheKey, blob: null, url: null, promise };

    return () => {
      cancelled = true;
    };
  }, [data, isSale, invoiceNumber, partyName, partyPhone, partyAddress]);

  useEffect(() => {
    return () => {
      if (preRenderedRef.current.url) {
        URL.revokeObjectURL(preRenderedRef.current.url);
      }
    };
  }, []);

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="max-w-md mx-auto py-8 px-4">
        <div
          className="rounded-2xl p-6 animate-pulse border"
          style={{
            backgroundColor: '#141416',
            borderColor: 'rgba(212, 175, 55, 0.25)',
            minHeight: '480px',
          }}
        >
          <div className="h-24 w-40 mx-auto rounded-lg bg-zinc-800/80 mb-6" />
          <div className="h-3 w-48 mx-auto rounded bg-zinc-800/80 mb-6" />
          <div className="space-y-3 mb-6">
            <div className="h-3 w-full rounded bg-zinc-800/70" />
            <div className="h-3 w-5/6 rounded bg-zinc-800/70" />
            <div className="h-3 w-4/6 rounded bg-zinc-800/70" />
          </div>
          <div className="h-12 w-full rounded-xl bg-amber-500/20 mt-10" />
        </div>
      </div>
    );
  }

  if (!data) return <div className="text-center py-10 text-red-500 font-semibold">Invoice not found.</div>;

  const triggerDownload = (file, fileName) => {
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleShare = async () => {
    if (isSharing) return;
    setIsSharing(true);

    try {
      let blob = preRenderedRef.current.blob;
      let imgUrl = preRenderedRef.current.url;

      if (!blob && preRenderedRef.current.promise) {
        const res = await preRenderedRef.current.promise;
        if (res) {
          blob = res.blob;
          imgUrl = res.url;
        }
      }

      if (!blob) {
        blob = await renderReceiptPngBlob({
          data,
          isSale,
          invoiceNumber,
          partyName,
          partyPhone,
          partyAddress,
        });
        imgUrl = URL.createObjectURL(blob);
      }

      const fileName = `${invoiceNumber}.png`;
      const file = new File([blob], fileName, {
        type: 'image/png',
        lastModified: Date.now(),
      });

      setPreviewBlob(blob);
      setPreviewImage(imgUrl);

      // Check if browser supports native file sharing (e.g. Safari on iOS, Chrome on Android)
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: `Invoice ${invoiceNumber}`,
          });
          setPreviewImage(null);
          return;
        } catch (shareErr) {
          if (shareErr.name === 'AbortError') {
            setPreviewImage(null);
            return;
          }
        }
      }
    } catch (error) {
      console.error('Error sharing image:', error);
      alert('Failed to generate receipt image: ' + error.message);
    } finally {
      setIsSharing(false);
    }
  };

  const handleCopyImage = async () => {
    try {
      if (navigator.clipboard && window.ClipboardItem && previewBlob) {
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': previewBlob })
        ]);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      } else {
        alert('Please press and hold the receipt image below and select "Copy".');
      }
    } catch (err) {
      console.warn('Clipboard copy error:', err);
      alert('Could not copy automatically. Please press and hold the receipt image and tap "Copy".');
    }
  };

  const handleWhatsAppTextShare = () => {
    const partyLabel = isSale ? 'Customer' : 'Supplier';
    const partyDisplay = (isSale ? data?.customerId?.name : data?.supplierId?.name) || partyLabel;
    const text = `*INVOICE ${invoiceNumber}*\n` +
      `*HAMDAN TRADERS*\n` +
      `Contact at: 0300-2970372\n` +
      `Date: ${format(new Date(data.date), 'dd/MM/yyyy')}\n` +
      `${partyLabel}: ${partyDisplay}\n` +
      (data.category ? `Category: ${data.category}\n` : '') +
      `--------------------------\n` +
      `*Grand Total: Rs. ${Number(data.grandTotal || 0).toLocaleString()}*\n` +
      `Paid: Rs. ${Number(data.paid || 0).toLocaleString()}\n` +
      `Remaining Balance: Rs. ${Number(data.remaining || 0).toLocaleString()}\n` +
      `Status: ${data.status}\n` +
      `--------------------------\n` +
      `Thank you for your business!`;

    const rawPhone = isSale ? data?.customerId?.phone : data?.supplierId?.phone;
    const phone = rawPhone ? rawPhone.replace(/[^0-9]/g, '') : '';
    const waUrl = phone
      ? `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(text)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;

    window.open(waUrl, '_blank');
  };

  const statusUpper = data.status === 'PAID' ? 'PAID' : data.status === 'PARTIAL' ? 'PARTIAL' : 'UNPAID';
  const statusStyle =
    statusUpper === 'PAID'
      ? { color: '#4ade80', borderColor: 'rgba(74, 222, 128, 0.7)', backgroundColor: 'rgba(34, 197, 94, 0.1)' }
      : statusUpper === 'PARTIAL'
      ? { color: '#fbbf24', borderColor: 'rgba(251, 191, 36, 0.7)', backgroundColor: 'rgba(245, 158, 11, 0.1)' }
      : { color: '#f87171', borderColor: 'rgba(248, 113, 113, 0.7)', backgroundColor: 'rgba(239, 68, 68, 0.08)' };

  return (
    <div className="max-w-md mx-auto mb-10 print:mb-0 print:max-w-none print:w-full">
      {/* Controls Bar (Hidden during print) */}
      <div className="flex justify-between items-center mb-5 print:hidden">
        <button
          onClick={() => navigate(-1)}
          className="text-gray-600 hover:text-gray-900 flex items-center font-medium text-sm transition-colors cursor-pointer"
        >
          <FiArrowLeft className="mr-1.5" /> Back
        </button>
        <div className="flex items-center gap-2">
          {!data.isCancelled && (
            <button
              onClick={() => navigate(isSale ? `/sales/edit/${data._id}` : `/purchases/edit/${data._id}`)}
              disabled={isSharing}
              className="flex px-3.5 py-1.5 bg-amber-600 text-white rounded-md shadow-sm hover:bg-amber-700 items-center text-sm font-medium disabled:opacity-50 transition-all cursor-pointer"
              title="Edit this invoice"
            >
              <FiEdit2 className="mr-1.5" /> Edit
            </button>
          )}
          <button
            onClick={handleShare}
            disabled={isSharing}
            className="flex px-3.5 py-1.5 bg-blue-600 text-white rounded-md shadow-sm hover:bg-blue-700 items-center text-sm font-medium disabled:opacity-70 disabled:cursor-wait transition-all cursor-pointer"
          >
            <FiShare2 className={`mr-1.5 ${isSharing ? 'animate-spin' : ''}`} />
            {isSharing ? 'Generating...' : 'Share / Image'}
          </button>
          <button
            onClick={handlePrint}
            disabled={isSharing}
            className="flex px-3.5 py-1.5 bg-gray-900 text-white rounded-md shadow-sm hover:bg-gray-800 items-center text-sm font-medium disabled:opacity-50 transition-all cursor-pointer"
          >
            <FiPrinter className="mr-1.5" /> Print
          </button>
        </div>
      </div>

      {/* =================================================================== */}
      {/* 1. DIGITAL LUXURY DARK & GOLD RECEIPT (Screen Preview Only)         */}
      {/* =================================================================== */}
      <div className="overflow-x-auto w-full pb-6 print:hidden">
        <div
          className="mx-auto rounded-[18px] p-2.5 shadow-2xl"
          style={{
            width: '100%',
            maxWidth: '380px',
            background: 'linear-gradient(180deg, #18181b 0%, #141416 50%, #111113 100%)',
            fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
          }}
        >
          {/* Inner Thin Gold Frame */}
          <div
            className="rounded-[14px] px-4 py-5"
            style={{
              border: '1px solid rgba(212, 175, 55, 0.36)',
            }}
          >
            {/* Header Logo */}
            <div className="flex justify-center mb-1">
              <img
                src="/receipt-logo.png"
                alt="Hamdan Traders"
                className="w-[248px] h-auto object-contain select-none"
              />
            </div>

            <GoldDivider />

            {/* Contact Line */}
            <div className="text-center text-[12px] font-semibold tracking-wide text-gray-100 py-0.5">
              ☎ 0300-2970372 &nbsp;•&nbsp; Delivery Available
            </div>

            <GoldDivider />

            {/* Metadata Rows */}
            <div className="space-y-2 text-[12.5px] my-3">
              <div className="flex items-start">
                <span className="w-24 shrink-0 font-medium" style={{ color: '#c9a959' }}>Invoice #</span>
                <span className="font-semibold text-gray-100">{invoiceNumber}</span>
              </div>
              <div className="flex items-start">
                <span className="w-24 shrink-0 font-medium" style={{ color: '#c9a959' }}>Date</span>
                <span className="font-semibold text-gray-100">{format(new Date(data.date), 'dd/MM/yyyy')}</span>
              </div>
              <div className="flex items-start">
                <span className="w-24 shrink-0 font-medium" style={{ color: '#c9a959' }}>Time</span>
                <span className="font-semibold text-gray-100">{format(new Date(data.date), 'hh:mm a')}</span>
              </div>
              {isSale && data.category && (
                <div className="flex items-start">
                  <span className="w-24 shrink-0 font-medium" style={{ color: '#c9a959' }}>Category</span>
                  <span className="font-semibold text-gray-100">{data.category}</span>
                </div>
              )}
              {partyName && (
                <>
                  <div className="flex items-start">
                    <span className="w-24 shrink-0 font-medium" style={{ color: '#c9a959' }}>
                      {isSale ? 'Customer' : 'Supplier'}
                    </span>
                    <span className="font-semibold text-gray-100 break-words">{partyName}</span>
                  </div>
                  {partyPhone && (
                    <div className="flex items-start">
                      <span className="w-24 shrink-0 font-medium" style={{ color: '#c9a959' }}>Phone</span>
                      <span className="font-semibold text-gray-100">{partyPhone}</span>
                    </div>
                  )}
                  {partyAddress && (
                    <div className="flex items-start">
                      <span className="w-24 shrink-0 font-medium" style={{ color: '#c9a959' }}>Address</span>
                      <span className="font-medium text-gray-200 text-[11.5px] break-words">{partyAddress}</span>
                    </div>
                  )}
                </>
              )}
            </div>

            <GoldDivider />

            {/* Borderless Luxury Items Table */}
            <table className="w-full border-collapse text-gray-100 my-3" style={{ tableLayout: 'fixed' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(212, 175, 55, 0.28)' }}>
                  <th
                    className="pb-2 text-left text-[10.5px] font-bold uppercase tracking-wider"
                    style={{ width: '44%', color: '#c9a959' }}
                  >
                    Item
                  </th>
                  <th
                    className="pb-2 text-center text-[10.5px] font-bold uppercase tracking-wider"
                    style={{ width: '16%', color: '#c9a959' }}
                  >
                    Rate
                  </th>
                  <th
                    className="pb-2 text-center text-[10.5px] font-bold uppercase tracking-wider"
                    style={{ width: '14%', color: '#c9a959' }}
                  >
                    Qty
                  </th>
                  <th
                    className="pb-2 text-right text-[10.5px] font-bold uppercase tracking-wider"
                    style={{ width: '26%', color: '#c9a959' }}
                  >
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((item, index) => {
                  const price = isSale ? item.price : item.cost;
                  const total = (price || 0) * item.quantity;
                  return (
                    <tr
                      key={index}
                      style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.08)' }}
                    >
                      <td className="py-2.5 pr-1 text-left text-[12.5px] font-semibold text-gray-100 break-words align-top">
                        {item.productId?.name || 'Unknown Product'}
                      </td>
                      <td className="py-2.5 text-center text-[12.5px] text-gray-200 align-top">
                        {Number(price || 0).toLocaleString()}
                      </td>
                      <td className="py-2.5 text-center text-[12.5px] text-gray-200 align-top">
                        {item.quantity}
                      </td>
                      <td className="py-2.5 text-right text-[12.5px] font-semibold text-gray-100 align-top whitespace-nowrap">
                        Rs. {Number(total || 0).toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Summary Rows */}
            <div className="space-y-1.5 text-[12.5px] mt-3 mb-4">
              <div className="flex justify-between items-center text-gray-300">
                <span>Subtotal</span>
                <span className="font-semibold text-gray-100">Rs. {Number(data.subtotal || 0).toLocaleString()}</span>
              </div>
              {data.discount > 0 && (
                <div className="flex justify-between items-center text-gray-300">
                  <span>Discount</span>
                  <span className="font-semibold text-gray-100">- Rs. {Number(data.discount || 0).toLocaleString()}</span>
                </div>
              )}
              <div className="flex justify-between items-center text-gray-300">
                <span>Paid</span>
                <span className="font-semibold text-gray-100">Rs. {Number(data.paid || 0).toLocaleString()}</span>
              </div>
              <div className="flex justify-between items-center text-white font-bold">
                <span>Balance</span>
                <span>Rs. {Number(data.remaining || 0).toLocaleString()}</span>
              </div>
            </div>

            {/* Highlighted TOTAL Gold Bar */}
            <div
              className="rounded-[10px] px-4 py-3 flex justify-between items-center mb-5"
              style={{
                background: 'linear-gradient(90deg, #e2be47 0%, #c79c29 100%)',
                color: '#141416',
              }}
            >
              <span className="text-[11.5px] font-bold uppercase tracking-[0.2em]">TOTAL</span>
              <span
                className="text-[20px] font-bold leading-none"
                style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
              >
                Rs. {Number(data.grandTotal || 0).toLocaleString()}
              </span>
            </div>

            {/* Status Pill */}
            <div className="flex justify-center mb-5">
              <span
                className="px-5 py-1 rounded-full text-[10.5px] font-bold uppercase tracking-[0.2em] border"
                style={statusStyle}
              >
                {statusUpper}
              </span>
            </div>

            {/* Footer */}
            <div
              className="text-center space-y-1 pb-4"
              style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
            >
              <p className="text-[12.5px] font-bold italic text-white">
                Behtareen Taste, Hamesha Aapke Sath!
              </p>
              <p className="text-[11.5px] text-gray-300">
                Thank you for your business.
              </p>
            </div>

            {/* Portfolio QR Gold Banner */}
            <a
              href="https://azanasghar.me"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-[10px] p-1.5 flex items-center gap-3 no-underline transition-opacity hover:opacity-95"
              style={{
                background: 'linear-gradient(90deg, #dcb842 0%, #c49727 100%)',
                color: '#141416',
                fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
              }}
            >
              <div className="bg-white rounded-[7px] p-1 shrink-0 flex items-center justify-center w-[54px] h-[54px]">
                <svg
                  viewBox={`0 0 ${PORTFOLIO_QR_SIZE} ${PORTFOLIO_QR_SIZE}`}
                  className="w-full h-full"
                  shapeRendering="crispEdges"
                  aria-label="QR code for azanasghar.me"
                >
                  <path d={PORTFOLIO_QR_PATH} fill="#111113" />
                </svg>
              </div>
              <div className="min-w-0 text-left leading-none">
                <p className="text-[8.5px] font-bold uppercase tracking-[0.13em] opacity-80">
                  POWERED BY
                </p>
                <p className="text-[15.5px] font-extrabold tracking-tight text-[#141416] truncate mt-0.5">
                  azanasghar.me
                </p>
                <p className="text-[9.5px] font-semibold opacity-90 mt-0.5">
                  Apna software banwayein — scan karein
                </p>
                <p className="text-[10.5px] font-bold text-[#141416] mt-0.5 flex items-center gap-1">
                  <FiPhone className="w-2.5 h-2.5 shrink-0" />
                  <span>0342-7066034</span>
                </p>
              </div>
            </a>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* 2. EXISTING BLACK & WHITE THERMAL RECEIPT (Print Only)              */}
      {/* =================================================================== */}
      <div className="hidden print:block w-full">
        <div
          id="printable-invoice"
          className="bg-white mx-auto text-black px-3 py-2 rounded-none max-w-[70mm] w-[92%]"
          style={{
            fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
            boxSizing: 'border-box',
            backgroundColor: '#ffffff',
            color: '#000000',
          }}
        >
          {/* Header */}
          <div style={{ textAlign: 'center', marginBottom: '12px' }}>
            <h2 style={{ fontSize: '24px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.04em', margin: '0 0 4px 0', color: '#000000' }}>
              HAMDAN TRADERS
            </h2>
            <p style={{ fontSize: '12px', fontWeight: 'normal', margin: '0 0 4px 0', color: '#000000' }}>
              Contact at : 0300-2970372
            </p>
            <p style={{ fontSize: '12px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.06em', margin: 0, color: '#000000' }}>
              DELIVERY AVAILABLE
            </p>
          </div>

          {/* Solid Separator */}
          <div style={{ borderBottom: '2px solid #000000', margin: '10px 0', width: '100%', height: 0 }} />

          {/* Invoice & Party Metadata */}
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', color: '#000000', marginBottom: '6px' }}>
            <tbody>
              <tr>
                <td style={{ width: '90px', fontWeight: 'bold', padding: '2px 0', verticalAlign: 'top' }}>Invoice #:</td>
                <td style={{ padding: '2px 0', verticalAlign: 'top' }}>{invoiceNumber}</td>
              </tr>
              <tr>
                <td style={{ width: '90px', fontWeight: 'bold', padding: '2px 0', verticalAlign: 'top' }}>Date:</td>
                <td style={{ padding: '2px 0', verticalAlign: 'top' }}>{format(new Date(data.date), 'dd/MM/yyyy')}</td>
              </tr>
              <tr>
                <td style={{ width: '90px', fontWeight: 'bold', padding: '2px 0', verticalAlign: 'top' }}>Time:</td>
                <td style={{ padding: '2px 0', verticalAlign: 'top' }}>{format(new Date(data.date), 'hh:mm a')}</td>
              </tr>
              {isSale && data.category && (
                <tr>
                  <td style={{ width: '90px', fontWeight: 'bold', padding: '2px 0', verticalAlign: 'top' }}>Category:</td>
                  <td style={{ padding: '2px 0', verticalAlign: 'top', fontWeight: 'bold' }}>{data.category}</td>
                </tr>
              )}

              {partyName && (
                <>
                  <tr>
                    <td colSpan={2} style={{ padding: '5px 0' }}>
                      <div style={{ borderBottom: '1px dashed #000000', width: '100%', height: 0 }} />
                    </td>
                  </tr>
                  <tr>
                    <td style={{ width: '90px', fontWeight: 'bold', padding: '2px 0', verticalAlign: 'top' }}>
                      {isSale ? 'Customer:' : 'Supplier:'}
                    </td>
                    <td style={{ padding: '2px 0', verticalAlign: 'top', fontWeight: '600', wordBreak: 'break-word' }}>
                      {partyName}
                    </td>
                  </tr>
                  {partyPhone && (
                    <tr>
                      <td style={{ width: '90px', fontWeight: 'bold', padding: '2px 0', verticalAlign: 'top' }}>Phone:</td>
                      <td style={{ padding: '2px 0', verticalAlign: 'top' }}>{partyPhone}</td>
                    </tr>
                  )}
                  {partyAddress && (
                    <tr>
                      <td style={{ width: '90px', fontWeight: 'bold', padding: '2px 0', verticalAlign: 'top' }}>Address:</td>
                      <td style={{ padding: '2px 0', verticalAlign: 'top', fontSize: '11px', wordBreak: 'break-word' }}>
                        {partyAddress}
                      </td>
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>

          {/* Solid Separator */}
          <div style={{ borderBottom: '2px solid #000000', margin: '10px 0', width: '100%', height: 0 }} />

          {/* Boxed Items Table */}
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              border: '1.5px solid #000000',
              tableLayout: 'fixed',
              fontSize: '11.5px',
              color: '#000000',
              marginBottom: '12px'
            }}
          >
            <thead>
              <tr style={{ backgroundColor: '#f9fafb' }}>
                <th style={{ width: '42%', border: '1px solid #000000', padding: '6px 5px', textAlign: 'left', fontWeight: 'bold' }}>
                  Item
                </th>
                <th style={{ width: '18%', border: '1px solid #000000', padding: '6px 3px', textAlign: 'center', fontWeight: 'bold' }}>
                  Rate
                </th>
                <th style={{ width: '15%', border: '1px solid #000000', padding: '6px 3px', textAlign: 'center', fontWeight: 'bold' }}>
                  Qty
                </th>
                <th style={{ width: '25%', border: '1px solid #000000', padding: '6px 5px', textAlign: 'right', fontWeight: 'bold' }}>
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((item, index) => {
                const price = isSale ? item.price : item.cost;
                const total = (price || 0) * item.quantity;
                return (
                  <tr key={index}>
                    <td style={{ border: '1px solid #000000', padding: '6px 5px', textAlign: 'left', verticalAlign: 'top', fontWeight: 'bold', wordBreak: 'break-word' }}>
                      {item.productId?.name || 'Unknown Product'}
                    </td>
                    <td style={{ border: '1px solid #000000', padding: '6px 3px', textAlign: 'center', verticalAlign: 'top' }}>
                      {price?.toLocaleString()}
                    </td>
                    <td style={{ border: '1px solid #000000', padding: '6px 3px', textAlign: 'center', verticalAlign: 'top' }}>
                      {item.quantity}
                    </td>
                    <td style={{ border: '1px solid #000000', padding: '6px 5px', textAlign: 'right', verticalAlign: 'top' }}>
                      Rs. {total.toLocaleString()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Totals Section (Right Aligned Table) */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', width: '100%', marginBottom: '10px' }}>
            <table style={{ width: '65%', borderCollapse: 'collapse', fontSize: '12px', color: '#000000' }}>
              <tbody>
                <tr>
                  <td style={{ textAlign: 'left', fontWeight: 'bold', padding: '3px 0' }}>Subtotal:</td>
                  <td style={{ textAlign: 'right', padding: '3px 0' }}>Rs. {data.subtotal?.toLocaleString()}</td>
                </tr>
                {data.discount > 0 && (
                  <tr>
                    <td style={{ textAlign: 'left', fontWeight: 'bold', padding: '3px 0' }}>Discount:</td>
                    <td style={{ textAlign: 'right', padding: '3px 0' }}>- Rs. {data.discount?.toLocaleString()}</td>
                  </tr>
                )}
                <tr>
                  <td style={{ textAlign: 'left', fontWeight: '900', fontSize: '13.5px', padding: '4px 0' }}>TOTAL:</td>
                  <td style={{ textAlign: 'right', fontWeight: '900', fontSize: '13.5px', padding: '4px 0' }}>Rs. {data.grandTotal?.toLocaleString()}</td>
                </tr>
                <tr>
                  <td style={{ textAlign: 'left', fontWeight: 'bold', padding: '3px 0' }}>Paid:</td>
                  <td style={{ textAlign: 'right', padding: '3px 0' }}>Rs. {data.paid?.toLocaleString()}</td>
                </tr>
                <tr>
                  <td colSpan={2} style={{ padding: '4px 0' }}>
                    <div style={{ borderBottom: '1px dashed #000000', width: '100%', height: 0 }} />
                  </td>
                </tr>
                <tr>
                  <td style={{ textAlign: 'left', fontWeight: 'bold', padding: '3px 0' }}>Balance:</td>
                  <td style={{ textAlign: 'right', fontWeight: 'bold', padding: '3px 0' }}>Rs. {data.remaining?.toLocaleString()}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Solid Separator */}
          <div style={{ borderBottom: '2px solid #000000', margin: '10px 0', width: '100%', height: 0 }} />

          {/* Status Section */}
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', color: '#000000', margin: '4px 0' }}>
            <tbody>
              <tr>
                <td style={{ textAlign: 'left', fontWeight: 'bold', padding: '2px 0' }}>Status:</td>
                <td style={{ textAlign: 'right', fontWeight: 'bold', fontSize: '13.5px', padding: '2px 0' }}>
                  {data.status === 'PAID' ? 'Paid' : data.status === 'PARTIAL' ? 'Partial' : 'Unpaid'}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Dashed Separator */}
          <div style={{ borderBottom: '1px dashed #000000', margin: '10px 0', width: '100%', height: 0 }} />

          {/* Footer */}
          <div style={{ textAlign: 'center', marginTop: '10px', fontSize: '12px', color: '#000000' }}>
            <p style={{ fontWeight: 'bold', fontStyle: 'italic', margin: '0 0 3px 0', fontSize: '12px' }}>
              Behtareen Taste, Hamesha Aapke Sath!
            </p>
            <p style={{ fontSize: '11px', color: '#374151', margin: '0 0 6px 0' }}>
              Thank you for your business.
            </p>
            <p style={{ fontSize: '10px', fontWeight: 'bold', color: '#4b5563', margin: 0 }}>
              -- Powered By: azanasghar.me --
            </p>
          </div>
        </div>
      </div>

      {/* Receipt Image Share & Preview Modal (Vital for iPhone Chrome & Desktop) */}
      {previewImage && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto print:hidden">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full overflow-hidden flex flex-col my-auto border border-gray-100 animate-in fade-in duration-200">
            {/* Modal Header */}
            <div className="px-4 py-3 bg-gray-900 text-white flex justify-between items-center">
              <div className="flex items-center gap-2">
                <span className="text-base">🧾</span>
                <span className="font-bold text-sm">Receipt Image Ready</span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="text-gray-300 hover:text-white p-1 rounded-md transition-colors cursor-pointer"
                title="Close"
              >
                <FiX size={20} />
              </button>
            </div>

            {/* iPhone Hint Banner */}
            <div className="bg-blue-50 px-4 py-2.5 border-b border-blue-100 text-xs text-blue-900 leading-snug">
              <span className="font-bold">📱 iPhone Tip:</span> Press & hold the receipt image below to <strong>Share / Copy</strong> directly to WhatsApp, or use the buttons below!
            </div>

            {/* Receipt Image Preview Container */}
            <div className="p-4 bg-gray-100 flex justify-center items-center max-h-[50vh] overflow-y-auto">
              <img
                src={previewImage}
                alt={`Invoice ${invoiceNumber}`}
                className="rounded-lg shadow-md max-w-full h-auto select-auto"
                style={{ WebkitTouchCallout: 'default' }}
              />
            </div>

            {/* Action Buttons */}
            <div className="p-4 bg-white space-y-2">
              <button
                type="button"
                onClick={handleCopyImage}
                className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-sm flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
              >
                {copied ? <FiCheck className="text-green-300 text-base" /> : <FiCopy className="text-base" />}
                {copied ? 'Image Copied to Clipboard!' : 'Copy Image to Clipboard'}
              </button>

              <button
                type="button"
                onClick={handleWhatsAppTextShare}
                className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-sm flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
              >
                <FaWhatsapp className="text-lg" />
                Share on WhatsApp (Summary)
              </button>

              <button
                type="button"
                onClick={() => triggerDownload(previewBlob, `${invoiceNumber}.png`)}
                className="w-full py-2.5 px-4 bg-gray-100 hover:bg-gray-200 text-gray-800 font-semibold rounded-xl text-sm flex items-center justify-center gap-2 border border-gray-200 transition-colors cursor-pointer"
              >
                <FiDownload className="text-base" />
                Download Image (PNG)
              </button>

              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="w-full py-1.5 text-xs text-gray-500 hover:text-gray-700 text-center font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Invoice;
