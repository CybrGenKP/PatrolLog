import { Resend } from 'resend';
import puppeteer from 'puppeteer';
import type { PatrolSession, PointOfInterest } from '../shared/schema.js';
import { sanitizeForPdf, truncateText } from './utils/sanitize.js';

// Initialize Resend with error handling
let resend: Resend | null = null;
try {
  if (!process.env.RESEND_API_KEY) {
    console.warn('⚠️  RESEND_API_KEY not configured - email functionality will not work');
  } else {
    resend = new Resend(process.env.RESEND_API_KEY);
    console.log('✅ Email service initialized successfully');
  }
} catch (error) {
  console.error('❌ Failed to initialize email service:', error);
}

// Test function to check Resend API connectivity
export async function testEmailService(): Promise<{ success: boolean; message: string; details?: any }> {
  try {
    if (!process.env.RESEND_API_KEY) {
      return { success: false, message: 'RESEND_API_KEY not configured' };
    }

    if (!resend) {
      return { success: false, message: 'Resend client not initialized' };
    }

    // Try a simple API call that doesn't send an email but tests the connection
    console.log('🧪 Testing Resend API connectivity...');
    
    // Note: We can't test without actually sending an email with Resend
    // But we can at least verify the client initialization and API key format
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey.startsWith('re_')) {
      return { 
        success: false, 
        message: 'Invalid API key format - Resend keys should start with "re_"',
        details: { keyPrefix: apiKey.substring(0, 8) + '...' }
      };
    }

    return { 
      success: true, 
      message: 'Email service configuration appears valid',
      details: { 
        keyPrefix: apiKey.substring(0, 12) + '...',
        clientInitialized: !!resend
      }
    };
  } catch (error: any) {
    return { 
      success: false, 
      message: `Email service test failed: ${error.message}`,
      details: error
    };
  }
}

// Simplified HTML generation for fallback
function generateSimpleHtmlReport(session: PatrolSession, pois: PointOfInterest[]): string {
  const formatTime = (hhmm: string) => {
    if (hhmm.length === 4) {
      return `${hhmm.slice(0, 2)}:${hhmm.slice(2, 4)}`;
    }
    return hhmm;
  };

  return `
    <html><head><title>MRCP Patrol Report</title></head><body style="font-family: Arial, sans-serif; margin: 20px;">
      <h1>Mount Roskill Community Patrol Report</h1>
      <h2>Session Information</h2>
      <p><strong>Date:</strong> ${sanitizeForPdf(session.date)}</p>
      <p><strong>Incident Number:</strong> ${sanitizeForPdf(session.incidentNumber)}</p>
      <p><strong>Patrol Type:</strong> ${sanitizeForPdf(session.patrolType)}</p>
      <p><strong>Driver:</strong> ${sanitizeForPdf(session.driverName)}</p>
      <p><strong>Observer 1:</strong> ${sanitizeForPdf(session.observer1Name)}</p>
      ${session.observer2Name ? `<p><strong>Observer 2:</strong> ${sanitizeForPdf(session.observer2Name)}</p>` : ''}
      <h2>Summary</h2>
      <p><strong>Total Distance:</strong> ${session.totalDistance} km</p>
      <p><strong>Total Duration:</strong> ${session.totalDuration}</p>
      <h2>Points of Interest</h2>
      ${pois.length > 0 ? pois.map(poi => `
        <div style="margin: 10px 0; padding: 10px; border: 1px solid #ccc;">
          <p><strong>${sanitizeForPdf(poi.location)}</strong> - ${formatTime(poi.time)}</p>
          <p>${sanitizeForPdf(poi.comments)}</p>
        </div>
      `).join('') : '<p>No points of interest recorded</p>'}
      ${session.additionalNotes ? `<h2>Additional Notes</h2><p>${sanitizeForPdf(session.additionalNotes)}</p>` : ''}
    </body></html>
  `;
}

// Timeout wrapper function that forces fallback after maximum time
async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, fallbackFn: () => T): Promise<T> {
  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      console.log(`⏰ Operation timed out after ${timeoutMs}ms, using fallback`);
      resolve(fallbackFn());
    }, timeoutMs);

    promise.then((result) => {
      clearTimeout(timeout);
      resolve(result);
    }).catch((error) => {
      clearTimeout(timeout);
      console.log(`❌ Operation failed: ${error.message}, using fallback`);
      resolve(fallbackFn());
    });
  });
}

export async function generatePatrolPDF(session: PatrolSession, pois: PointOfInterest[]): Promise<Buffer> {
  console.log('📄 Starting PDF generation with enhanced timeout settings and fallback...');
  
  // Create fallback function
  const createFallback = () => {
    console.log('📄 Creating HTML fallback report...');
    const htmlContent = generateSimpleHtmlReport(session, pois);
    return Buffer.from(htmlContent, 'utf-8');
  };
  
  // Wrap the entire PDF generation process with a hard timeout
  return withTimeout(generatePDFInternal(session, pois), 90000, createFallback); // 90 second hard limit
}

async function generatePDFInternal(session: PatrolSession, pois: PointOfInterest[]): Promise<Buffer> {
  console.log('📄 Starting internal PDF generation...');
  
  let browser;
  try {
    browser = await puppeteer.launch({
      headless: true,
      executablePath: '/nix/store/zi4f80l169xlmivz8vja8wlphq74qqk0-chromium-125.0.6422.141/bin/chromium',
      protocolTimeout: 120000, // 2 minutes for protocol operations
      args: [
        '--no-sandbox', 
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--no-first-run',
        '--no-zygote',
        '--single-process',
        '--disable-gpu',
        '--disable-background-timer-throttling',
        '--disable-backgrounding-occluded-windows',
        '--disable-renderer-backgrounding',
        '--disable-features=TranslateUI,VizDisplayCompositor,AudioServiceOutOfProcess',
        '--disable-ipc-flooding-protection',
        '--disable-background-networking',
        '--disable-default-apps',
        '--disable-extensions',
        '--disable-sync',
        '--disable-plugins',
        '--disable-images',
        '--disable-javascript',
        '--disable-plugins-discovery',
        '--metrics-recording-only',
        '--no-default-browser-check',
        '--no-pings',
        '--password-store=basic',
        '--use-mock-keychain',
        '--disable-web-security',
        '--virtual-time-budget=60000'
      ],
      timeout: 45000 // 45 seconds for browser launch
    });
  } catch (launchError) {
    console.error('❌ Browser launch failed:', launchError);
    throw new Error(`Browser launch failed: ${launchError instanceof Error ? launchError.message : 'Unknown error'}`);
  }
  
  const page = await browser.newPage();
  
  // Set longer timeouts for production stability
  page.setDefaultTimeout(60000); // 60 seconds for page operations
  page.setDefaultNavigationTimeout(60000); // 60 seconds for navigation
  
  try {
    console.log('📄 Configuring page for PDF generation...');
    
    // Set viewport first (faster operation)
    await page.setViewport({ width: 1200, height: 1600, deviceScaleFactor: 1 });
    
    // Set user agent (might timeout in production)
    await page.setUserAgent('Mozilla/5.0 (Linux; x86_64) AppleWebKit/537.36 KHTML PDF Generator').catch(err => {
      console.warn('⚠️ Could not set user agent:', err.message);
    });
    
    console.log('📄 Page configured successfully');
  } catch (configError) {
    console.warn('⚠️ Some page configuration failed, continuing anyway:', configError instanceof Error ? configError.message : 'Unknown error');
  }
  
  // Format HHMM time for display (1430 -> 14:30)
  const formatTime = (hhmm: string) => {
    if (hhmm.length === 4) {
      return `${hhmm.slice(0, 2)}:${hhmm.slice(2, 4)}`;
    }
    return hhmm;
  };

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>MRCP Patrol Session Report</title>
      <style>
        body {
          font-family: Arial, sans-serif;
          margin: 20px;
          color: #333;
          line-height: 1.4;
        }
        .header {
          text-align: center;
          border-bottom: 3px solid #2563eb;
          padding-bottom: 15px;
          margin-bottom: 25px;
        }
        .logo-area {
          margin-bottom: 10px;
        }
        .title {
          font-size: 24px;
          font-weight: bold;
          color: #2563eb;
          margin: 0;
        }
        .subtitle {
          font-size: 14px;
          color: #666;
          margin: 5px 0 0 0;
        }
        .section {
          margin-bottom: 25px;
          page-break-inside: avoid;
        }
        .section-title {
          font-size: 18px;
          font-weight: bold;
          color: #2563eb;
          border-bottom: 1px solid #e5e7eb;
          padding-bottom: 5px;
          margin-bottom: 15px;
        }
        .info-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 15px;
          margin-bottom: 15px;
        }
        .info-item {
          background: #f8fafc;
          padding: 10px;
          border-radius: 4px;
          border-left: 3px solid #2563eb;
        }
        .info-label {
          font-weight: bold;
          color: #374151;
          font-size: 12px;
          text-transform: uppercase;
          margin-bottom: 4px;
        }
        .info-value {
          font-size: 16px;
          color: #111827;
        }
        .poi-item {
          background: #f8fafc;
          padding: 12px;
          border-radius: 4px;
          border-left: 3px solid #16a34a;
          margin-bottom: 10px;
        }
        .poi-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 8px;
        }
        .poi-location {
          font-weight: bold;
          font-size: 16px;
          color: #111827;
        }
        .poi-time {
          font-family: 'Courier New', monospace;
          font-weight: bold;
          color: #16a34a;
          background: white;
          padding: 2px 6px;
          border-radius: 3px;
        }
        .poi-description {
          color: #374151;
          font-size: 14px;
          line-height: 1.5;
        }
        .calculations {
          background: #eff6ff;
          padding: 15px;
          border-radius: 6px;
          border: 1px solid #bfdbfe;
        }
        .calc-row {
          display: flex;
          justify-content: space-between;
          margin-bottom: 8px;
        }
        .calc-row:last-child {
          margin-bottom: 0;
          font-weight: bold;
          font-size: 16px;
          border-top: 1px solid #bfdbfe;
          padding-top: 8px;
          margin-top: 8px;
        }
        .no-data {
          text-align: center;
          color: #6b7280;
          font-style: italic;
          padding: 20px;
        }
        @media print {
          body { margin: 0; }
          .section { page-break-inside: avoid; }
        }
      </style>
    </head>
    <body>
      <div class="header">
        <div class="logo-area">
          🚔
        </div>
        <h1 class="title">Mount Roskill Community Patrol</h1>
        <p class="subtitle">Patrol Session Report</p>
      </div>

      <div class="section">
        <h2 class="section-title">Session Information</h2>
        <div class="info-grid">
          <div class="info-item">
            <div class="info-label">Date</div>
            <div class="info-value">${sanitizeForPdf(session.date)}</div>
          </div>
          <div class="info-item">
            <div class="info-label">Incident Number</div>
            <div class="info-value">${sanitizeForPdf(session.incidentNumber)}</div>
          </div>
          <div class="info-item">
            <div class="info-label">Patrol Type</div>
            <div class="info-value">${sanitizeForPdf(session.patrolType)}</div>
          </div>
          <div class="info-item">
            <div class="info-label">Vehicle</div>
            <div class="info-value">${sanitizeForPdf(session.carNumber)} (${sanitizeForPdf(session.carColour)})</div>
          </div>
          <div class="info-item">
            <div class="info-label">Start Time</div>
            <div class="info-value">${formatTime(session.startTime)}</div>
          </div>
          <div class="info-item">
            <div class="info-label">End Time</div>
            <div class="info-value">${formatTime(session.endTime)}</div>
          </div>
          <div class="info-item">
            <div class="info-label">Start Odometer</div>
            <div class="info-value">${session.startKm} km</div>
          </div>
          <div class="info-item">
            <div class="info-label">End Odometer</div>
            <div class="info-value">${session.endKm} km</div>
          </div>
        </div>
      </div>

      <div class="section">
        <h2 class="section-title">Personnel</h2>
        <div class="info-grid">
          <div class="info-item">
            <div class="info-label">Driver</div>
            <div class="info-value">${sanitizeForPdf(session.driverName)} (${sanitizeForPdf(session.driverPhone)})</div>
          </div>
          <div class="info-item">
            <div class="info-label">Observer 1</div>
            <div class="info-value">${sanitizeForPdf(session.observer1Name) || 'N/A'}${session.observer1Phone ? ` (${sanitizeForPdf(session.observer1Phone)})` : ''}</div>
          </div>
          ${session.observer2Name ? `
          <div class="info-item">
            <div class="info-label">Observer 2</div>
            <div class="info-value">${sanitizeForPdf(session.observer2Name)}${session.observer2Phone ? ` (${sanitizeForPdf(session.observer2Phone)})` : ''}</div>
          </div>` : ''}
        </div>
      </div>

      <div class="section">
        <h2 class="section-title">Patrol Summary</h2>
        <div class="calculations">
          <div class="calc-row">
            <span>Total Distance:</span>
            <span>${session.totalDistance} km</span>
          </div>
          <div class="calc-row">
            <span>Total Duration:</span>
            <span>${session.totalDuration}</span>
          </div>
        </div>
      </div>

      <div class="section">
        <h2 class="section-title">Points of Interest</h2>
        ${pois.length > 0 ? pois.map(poi => `
          <div class="poi-item">
            <div class="poi-header">
              <div class="poi-location">${sanitizeForPdf(truncateText(poi.location, 100))}</div>
              <div class="poi-time">${formatTime(poi.time)}</div>
            </div>
            <div class="poi-description">${sanitizeForPdf(truncateText(poi.comments, 300))}</div>
          </div>
        `).join('') : '<div class="no-data">No points of interest recorded</div>'}
      </div>

      <div class="section">
        <h2 class="section-title">Additional Notes</h2>
        ${session.additionalNotes ? `
          <div class="info-item" style="background: #f0f9ff; border-left: 3px solid #0ea5e9;">
            <div style="color: #0f172a; line-height: 1.6; white-space: pre-wrap;">${sanitizeForPdf(truncateText(session.additionalNotes, 1500))}</div>
          </div>
        ` : '<div class="no-data">No additional notes available</div>'}
      </div>
    </body>
    </html>
  `;

  try {
    console.log('📄 Setting page content...');
    await page.setContent(html, {
      waitUntil: 'domcontentloaded', // Don't wait for all resources
      timeout: 45000 // 45 seconds timeout for content loading
    });
    
    console.log('📄 Generating PDF...');
    const pdf = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: {
        top: '20px',
        bottom: '20px',
        left: '20px',
        right: '20px'
      },
      timeout: 60000 // 60 seconds timeout for PDF generation
    });

    console.log('📄 PDF generated successfully, closing browser...');
    await browser.close();
    return Buffer.from(pdf);
    
  } catch (error) {
    console.error('❌ PDF generation failed, will try fallback:', error);
    
    // Close browser properly
    try {
      await browser.close();
    } catch (closeError) {
      console.error('❌ Failed to close browser:', closeError);
    }
    
    // For any error in internal PDF generation, let the outer timeout wrapper handle it
    throw new Error(`PDF generation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

export async function sendPatrolReport(
  session: PatrolSession, 
  pois: PointOfInterest[], 
  recipientEmail: string,
  senderEmail: string = 'info@cybrgen.nz'
): Promise<void> {
  console.log('📧 Starting email send process for session:', session.id);
  console.log('📧 Recipient:', recipientEmail);
  console.log('📧 Sender:', senderEmail);
  console.log('🔑 API Key available:', !!process.env.RESEND_API_KEY);
  console.log('🔑 API Key prefix:', process.env.RESEND_API_KEY?.substring(0, 8) + '...');
  
  try {
    if (!resend) {
      console.error('❌ Resend client not initialized - RESEND_API_KEY missing');
      throw new Error('Email service not configured. Please set RESEND_API_KEY environment variable.');
    }

    console.log('📄 Generating report for session:', session.incidentNumber);
    const reportBuffer = await generatePatrolPDF(session, pois);
    console.log('✅ Report generated successfully, size:', reportBuffer.length, 'bytes');
    
    // Determine file type based on content (PDF starts with %PDF, HTML starts with <)
    const isPdf = reportBuffer.toString('utf8', 0, 4) === '%PDF';
    const fileExtension = isPdf ? 'pdf' : 'html';
    const contentType = isPdf ? 'application/pdf' : 'text/html';
    
    const filename = `MRCP_Patrol_${session.incidentNumber}_${session.date.replace(/\//g, '-')}.${fileExtension}`;
    console.log('📧 Sending email with filename:', filename, `(${isPdf ? 'PDF' : 'HTML'} format)`);
    
    let emailResult;
    try {
      emailResult = await resend.emails.send({
        from: senderEmail,
        to: recipientEmail,
        subject: `MRCP Patrol Report - ${session.incidentNumber} (${session.date})`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h2 style="color: #2563eb;">Mount Roskill Community Patrol Report</h2>
            
            <p>Please find attached the patrol session report for:</p>
            
            <div style="background: #f8fafc; padding: 15px; border-radius: 8px; margin: 20px 0;">
              <strong>Incident Number:</strong> ${session.incidentNumber}<br>
              <strong>Date:</strong> ${session.date}<br>
              <strong>Patrol Type:</strong> ${session.patrolType}<br>
              <strong>Duration:</strong> ${session.totalDuration}<br>
              <strong>Distance:</strong> ${session.totalDistance} km<br>
              <strong>Personnel:</strong> ${session.driverName} (Driver), ${session.observer1Name || 'N/A'} (Observer)
            </div>
            
            <p>The attached PDF contains complete details including points of interest and additional notes.</p>
            
            <p style="color: #666; font-size: 12px; margin-top: 30px;">
              This report was generated automatically by the MRCP Patrol Management System.
            </p>
          </div>
        `,
        attachments: [
          {
            filename,
            content: reportBuffer,
          },
        ],
      });
    } catch (resendError: any) {
      console.error('❌ Resend API call failed:', resendError);
      console.error('❌ Error name:', resendError?.name);
      console.error('❌ Error message:', resendError?.message);
      console.error('❌ Error status:', resendError?.status);
      console.error('❌ Error code:', resendError?.code);
      console.error('❌ Full error object:', JSON.stringify(resendError, null, 2));
      
      // Re-throw with more specific error information
      if (resendError?.message?.includes('API key')) {
        throw new Error(`Resend API key invalid or unauthorized: ${resendError.message}`);
      }
      if (resendError?.message?.includes('domain')) {
        throw new Error(`Email domain verification issue: ${resendError.message}`);
      }
      if (resendError?.message?.includes('network') || resendError?.code === 'ENOTFOUND') {
        throw new Error(`Network connectivity issue: ${resendError.message}`);
      }
      
      throw new Error(`Resend API error: ${resendError?.message || 'Unknown API error'}`);
    }

    console.log('✅ Email API response:', emailResult);
    
    // Check for Resend API errors
    if (emailResult.error) {
      console.error('❌ Resend API error:', emailResult.error);
      
      const errorData = emailResult.error as any;
      
      if (errorData.statusCode === 403 && errorData.error?.includes('verify a domain')) {
        throw new Error('Email domain not verified. Please verify your domain at resend.com/domains to send emails from this address.');
      }
      
      if (errorData.statusCode === 403 && errorData.error?.includes('testing emails')) {
        throw new Error('Testing API key can only send to verified email addresses. Please verify your domain or use the verified email address.');
      }
      
      throw new Error(`Email service error: ${errorData.error || errorData.message || 'Unknown error'}`);
    }
    
    console.log('✅ Email sent successfully!');
  } catch (error) {
    console.error('❌ Failed to send patrol report email:', error);
    
    // Log more specific error details
    if (error instanceof Error) {
      console.error('❌ Error message:', error.message);
      console.error('❌ Error stack:', error.stack);
    }
    
    // Check if it's a Resend API error
    if (error && typeof error === 'object' && 'message' in error) {
      console.error('❌ API Error details:', error);
    }
    
    throw new Error(`Failed to send patrol report via email: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}