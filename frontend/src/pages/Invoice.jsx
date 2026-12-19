import React, { useState, useEffect, useRef } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { FiPrinter, FiArrowLeft, FiShare2, FiEdit2, FiCopy, FiCheck, FiX, FiDownload } from 'react-icons/fi';
import { FaWhatsapp, FaPhoneAlt, FaTruck } from 'react-icons/fa';
import { format } from 'date-fns';
import { preloadReceiptLogo, renderReceiptPngBlob } from '../utils/receiptCanvas';

const GoldDivider = () => (
  <div className="flex items-center justify-center my-3.5 px-1">
    <div
      className="flex-1 h-px"
      style={{
        background: 'linear-gradient(90deg, rgba(212,181,126,0.04) 0%, rgba(212,181,126,0.5) 55%, rgba(245,220,120,0.9) 100%)',
      }}
    />
    <div
      className="mx-3 w-2 h-2 rotate-45 shrink-0"
      style={{
        backgroundColor: '#F5DC78',
        boxShadow: '0 0 7px rgba(245, 220, 120, 0.7)',
      }}
    />
    <div
      className="flex-1 h-px"
      style={{
        background: 'linear-gradient(90deg, rgba(245,220,120,0.9) 0%, rgba(212,181,126,0.5) 45%, rgba(212,181,126,0.04) 100%)',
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
  const [digitalReceipt, setDigitalReceipt] = useState(null);
  const [copied, setCopied] = useState(false);

  const preRenderedRef = useRef({ key: null, blob: null, file: null, url: null, promise: null });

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
    if (preRenderedRef.current.key === cacheKey && preRenderedRef.current.blob) return;

    let cancelled = false;
    const prevUrl = preRenderedRef.current.url;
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
        const url = URL.createObjectURL(blob);
        const file = new File([blob], `${invoiceNumber}.png`, {
          type: 'image/png',
          lastModified: Date.now(),
        });
        preRenderedRef.current = { key: cacheKey, blob, file, url, promise: null };
        setDigitalReceipt({ key: cacheKey, url });
        if (prevUrl && prevUrl !== url) {
          setTimeout(() => URL.revokeObjectURL(prevUrl), 5000);
        }
        return { blob, file, url };
      })
      .catch(() => null);

    preRenderedRef.current = { key: cacheKey, blob: null, file: null, url: prevUrl, promise };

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

    // Fast path: if pre-rendered File is already ready, call navigator.share SYNCHRONOUSLY
    // inside the click gesture so iOS/Android never drops the image share token.
    const cached = preRenderedRef.current;
    if (cached.blob && cached.file && cached.url) {
      if (navigator.canShare && navigator.canShare({ files: [cached.file] })) {
        setIsSharing(true);
        try {
          await navigator.share({ files: [cached.file] });
          return;
        } catch (shareErr) {
          if (shareErr.name === 'AbortError') return;
        } finally {
          setIsSharing(false);
        }
      }
      setPreviewBlob(cached.blob);
      setPreviewImage(cached.url);
      return;
    }

    setIsSharing(true);

    try {
      let blob = cached.blob;
      let file = cached.file;
      let imgUrl = cached.url;

      if (!blob && cached.promise) {
        const res = await cached.promise;
        if (res) {
          blob = res.blob;
          file = res.file;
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
        file = new File([blob], `${invoiceNumber}.png`, {
          type: 'image/png',
          lastModified: Date.now(),
        });
        imgUrl = URL.createObjectURL(blob);
      }

      setPreviewBlob(blob);
      setPreviewImage(imgUrl);

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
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
      ? { color: '#4ade80', borderColor: 'rgba(74, 222, 128, 0.78)', backgroundColor: 'rgba(34, 197, 94, 0.1)' }
      : statusUpper === 'PARTIAL'
      ? { color: '#F5DC78', borderColor: 'rgba(245, 220, 120, 0.78)', backgroundColor: 'rgba(237, 185, 73, 0.1)' }
      : { color: '#FB4B4D', borderColor: '#FB4B4D', backgroundColor: 'rgba(251, 75, 77, 0.08)' };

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
      {digitalReceipt?.key === `${data._id}-${data.updatedAt || ''}-${data.status}-${data.paid}` && digitalReceipt?.url ? (
        <img src={digitalReceipt.url} alt={`Invoice ${invoiceNumber}`}
          className="mx-auto w-full max-w-[420px] pb-6 print:hidden rounded-[18px]" />
      ) : (
        <div
          className="mx-auto w-full max-w-[420px] mb-6 rounded-[18px] animate-pulse print:hidden flex flex-col items-center justify-center p-8"
          style={{
            background: 'linear-gradient(180deg, #0c0c0c 0%, #050505 55%, #030303 100%)',
            border: '1.5px solid rgba(212, 181, 126, 0.45)',
            minHeight: '620px',
          }}
        >
          <img
            src="/receipt-emblem.png"
            alt="Hamdan Traders"
            className="w-28 h-28 object-contain opacity-90 mb-4"
          />
          <p className="text-xs font-semibold tracking-widest uppercase" style={{ color: '#f1c762' }}>
            Preparing Receipt...
          </p>
        </div>
      )}
      {/* Keep old fallback JSX removed from screen so layout never jumps/scatters */}
      {false && (
      <div className="overflow-x-auto w-full pb-6 print:hidden">
        <div
          className="mx-auto rounded-[18px] p-1.5 shadow-2xl relative overflow-hidden"
          style={{
            width: '100%',
            maxWidth: '435px',
            background: 'linear-gradient(180deg, #060606 0%, #0F0F0F 45%, #080808 85%, #040406 100%)',
            border: '1.4px solid #D4B57E',
            fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
          }}
        >
          {/* Ambient warm gold glow behind logo */}
          <div
            className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-80 h-64 rounded-full"
            style={{
              background: 'radial-gradient(circle, rgba(245, 220, 120, 0.12) 0%, rgba(212, 181, 126, 0.03) 55%, transparent 75%)',
            }}
          />

          {/* Inner Champagne Metallic Gold Frame */}
          <div
            className="relative rounded-[13px] px-4 py-4"
            style={{
              border: '1.1px solid #BC9B66',
              boxShadow: '0 0 8px rgba(212, 181, 126, 0.2)',
            }}
          >
            {/* Header Logo */}
            <div className="flex justify-center -mt-1 mb-0">
              <img
                src="/receipt-logo.png"
                alt="Hamdan Traders"
                className="w-[335px] max-w-full h-auto object-contain select-none"
              />
            </div>

            <GoldDivider />

            {/* Contact Line with small gold icons & vertical divider */}
            <div className="flex items-center justify-center gap-3 text-[13.5px] font-semibold tracking-wide text-gray-100 py-0.5">
              <span className="inline-flex items-center gap-1.5">
                <FaPhoneAlt className="w-3 h-3 shrink-0" style={{ color: '#E8BE5E' }} />
                <span>0300-2970372</span>
              </span>
              <span
                className="w-px h-3.5 shrink-0"
                style={{ backgroundColor: 'rgba(212, 181, 126, 0.5)' }}
              />
              <span className="inline-flex items-center gap-1.5">
                <FaTruck className="w-3.5 h-3.5 shrink-0" style={{ color: '#E8BE5E' }} />
                <span>Delivery Available</span>
              </span>
            </div>

            <GoldDivider />

            {/* Metadata Rows */}
            <div className="space-y-2 text-[14.5px] my-3">
              <div className="flex items-start">
                <span className="w-26 shrink-0 font-semibold" style={{ color: '#F4E1B9' }}>Invoice #</span>
                <span className="font-medium text-gray-100">{invoiceNumber}</span>
              </div>
              <div className="flex items-start">
                <span className="w-26 shrink-0 font-semibold" style={{ color: '#F4E1B9' }}>Date</span>
                <span className="font-medium text-gray-100">{format(new Date(data.date), 'dd/MM/yyyy')}</span>
              </div>
              <div className="flex items-start">
                <span className="w-26 shrink-0 font-semibold" style={{ color: '#F4E1B9' }}>Time</span>
                <span className="font-medium text-gray-100">{format(new Date(data.date), 'hh:mm a')}</span>
              </div>
              {isSale && data.category && (
                <div className="flex items-start">
                  <span className="w-26 shrink-0 font-semibold" style={{ color: '#F4E1B9' }}>Category</span>
                  <span className="font-bold text-white">{data.category}</span>
                </div>
              )}
              {partyName && (
                <>
                  <div className="flex items-start">
                    <span className="w-26 shrink-0 font-semibold" style={{ color: '#F4E1B9' }}>
                      {isSale ? 'Customer' : 'Supplier'}
                    </span>
                    <span className="font-medium text-gray-100 break-words">{partyName}</span>
                  </div>
                  {partyPhone && (
                    <div className="flex items-start">
                      <span className="w-26 shrink-0 font-semibold" style={{ color: '#F4E1B9' }}>Phone</span>
                      <span className="font-medium text-gray-100">{partyPhone}</span>
                    </div>
                  )}
                  {partyAddress && (
                    <div className="flex items-start">
                      <span className="w-26 shrink-0 font-semibold" style={{ color: '#F4E1B9' }}>Address</span>
                      <span className="font-medium text-gray-200 text-[13px] break-words">{partyAddress}</span>
                    </div>
                  )}
                </>
              )}
            </div>

            <GoldDivider />

            {/* Borderless Luxury Items Table */}
            <table className="w-full border-collapse text-gray-100 my-3" style={{ tableLayout: 'fixed' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(212, 181, 126, 0.36)' }}>
                  <th
                    className="pb-2 text-left text-[12px] font-bold uppercase tracking-wider"
                    style={{ width: '44%', color: '#F4E1B9' }}
                  >
                    Item
                  </th>
                  <th
                    className="pb-2 text-center text-[12px] font-bold uppercase tracking-wider"
                    style={{ width: '16%', color: '#F4E1B9' }}
                  >
                    Rate
                  </th>
                  <th
                    className="pb-2 text-center text-[12px] font-bold uppercase tracking-wider"
                    style={{ width: '14%', color: '#F4E1B9' }}
                  >
                    Qty
                  </th>
                  <th
                    className="pb-2 text-right text-[12px] font-bold uppercase tracking-wider"
                    style={{ width: '26%', color: '#F4E1B9' }}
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
                      style={{ borderBottom: '1px solid rgba(212, 181, 126, 0.2)' }}
                    >
                      <td className="py-2.5 pr-1 text-left text-[14.5px] font-semibold text-white break-words align-top">
                        {item.productId?.name || 'Unknown Product'}
                      </td>
                      <td className="py-2.5 text-center text-[14px] text-gray-100 align-top">
                        {Number(price || 0).toLocaleString()}
                      </td>
                      <td className="py-2.5 text-center text-[14px] text-gray-100 align-top">
                        {item.quantity}
                      </td>
                      <td className="py-2.5 text-right text-[14.5px] font-semibold text-gray-100 align-top whitespace-nowrap">
                        Rs. {Number(total || 0).toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Summary Rows */}
            <div className="space-y-1.5 text-[14.5px] mt-3 mb-4">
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
              <div className="flex justify-between items-center font-bold" style={{ color: '#F7DEBF' }}>
                <span>Balance</span>
                <span>Rs. {Number(data.remaining || 0).toLocaleString()}</span>
              </div>
            </div>

            {/* Highlighted TOTAL Metallic Gold Bar */}
            <div
              className="rounded-[10px] px-4 py-3 flex items-center mb-5"
              style={{
                background: 'linear-gradient(180deg, #EDB949 0%, #E8B341 28%, #E3AB3A 55%, #DFA635 80%, #D99D2B 100%)',
                color: '#0C0100',
                border: '1px solid rgba(245, 220, 120, 0.45)',
                boxShadow: '0 0 14px rgba(237, 185, 73, 0.24)',
              }}
            >
              <span className="text-[13px] font-bold uppercase tracking-[0.2em]">TOTAL</span>
              <span
                className="w-px h-6 mx-4 shrink-0"
                style={{ backgroundColor: 'rgba(12, 1, 0, 0.65)' }}
              />
              <span
                className="ml-auto text-[23px] font-bold leading-none"
                style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
              >
                Rs. {Number(data.grandTotal || 0).toLocaleString()}
              </span>
            </div>

            {/* Status Pill */}
            <div className="flex justify-center mb-5">
              <span
                className="px-5 py-1 rounded-full text-[12px] font-bold uppercase tracking-[0.2em] border"
                style={statusStyle}
              >
                {statusUpper}
              </span>
            </div>

            {/* Footer */}
            <div
              className="text-center space-y-1 pb-1"
              style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
            >
              <p className="text-[14.5px] font-bold italic" style={{ color: '#F1E5BD' }}>
                Behtareen Taste, Hamesha Aapke Sath!
              </p>
              <div className="flex items-center justify-center gap-2.5 px-1">
                <div
                  className="flex-1 h-px"
                  style={{
                    background: 'linear-gradient(90deg, rgba(212,181,126,0.04) 0%, rgba(212,181,126,0.58) 100%)',
                  }}
                />
                <p className="text-[13px] text-gray-200 shrink-0">
                  Thank you for your business.
                </p>
                <div
                  className="flex-1 h-px"
                  style={{
                    background: 'linear-gradient(90deg, rgba(212,181,126,0.58) 0%, rgba(212,181,126,0.04) 100%)',
                  }}
                />
              </div>
              <div
                className="pt-2 flex justify-center items-start text-[11.5px] leading-tight"
                style={{ fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif" }}
              >
                <span className="font-medium text-gray-400 mr-1">Powered By :</span>
                <a
                  href="https://azanasghar.me"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex flex-col items-center no-underline"
                >
                  <span className="text-[12px] font-bold text-gray-100 hover:text-amber-300 transition-colors">
                    azanasghar.me
                  </span>
                  <svg
                    viewBox="0 0 96 16"
                    className="w-full h-[14px] -mt-0.5 overflow-visible"
                    fill="none"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id="goldCurvedArrow" x1="0" y1="0" x2="96" y2="0" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#c79c29" />
                        <stop offset="50%" stopColor="#e2be47" />
                        <stop offset="100%" stopColor="#facc15" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M 2 3 Q 48 16 93 4"
                      stroke="url(#goldCurvedArrow)"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 88 1.5 L 93.5 4 L 90 9"
                      stroke="#facc15"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>

      )}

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
