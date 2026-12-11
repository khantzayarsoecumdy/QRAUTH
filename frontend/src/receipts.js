import { formatDate, formatPrice } from './format.js'

const WIDTH = 1240
const HEIGHT = 1754
const MARGIN = 96

export async function downloadOrderReceipt(order) {
  let page = createPage(1, order)
  const pages = [page.canvas]

  const itemsTop = 570
  drawTableHeading(page.context, itemsTop)
  page.y = itemsTop + 72

  for (const line of order.lines) {
    page.context.font = '500 34px system-ui, -apple-system, "Segoe UI", sans-serif'
    const optionText = (line.selectedOptions ?? []).map((option) =>
      `${option.name}${Number(option.additionalPrice) > 0 ? ` (+${formatPrice(option.additionalPrice)})` : ''}`).join(' · ')
    const detail = [optionText, line.note ? `Note: ${line.note}` : ''].filter(Boolean).join(' · ')
    const nameLines = wrapText(page.context, `${line.quantity}× ${line.name}${detail ? ` · ${detail}` : ''}`, WIDTH - MARGIN * 2 - 310)
    const rowHeight = Math.max(70, nameLines.length * 43 + 22)
    if (page.y + rowHeight > HEIGHT - 260) {
      page = createPage(pages.length + 1, order, true)
      pages.push(page.canvas)
      drawTableHeading(page.context, 260)
      page.y = 332
    }

    page.context.strokeStyle = '#d9e3dc'
    page.context.beginPath()
    page.context.moveTo(MARGIN, page.y)
    page.context.lineTo(WIDTH - MARGIN, page.y)
    page.context.stroke()

    page.context.font = '500 34px system-ui, -apple-system, "Segoe UI", sans-serif'
    page.context.fillStyle = '#1c2b23'
    page.context.textAlign = 'left'
    nameLines.forEach((text, index) => page.context.fillText(text, MARGIN, page.y + 17 + index * 43))
    page.context.textAlign = 'right'
    page.context.fillText(formatPrice(line.lineTotal), WIDTH - MARGIN, page.y + 17)
    page.y += rowHeight
  }

  if (page.y + 250 > HEIGHT - 100) {
    page = createPage(pages.length + 1, order, true)
    pages.push(page.canvas)
    page.y = 330
  }
  drawSummary(page.context, page.y + 34, order)

  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  pages.forEach((canvas, index) => {
    if (index > 0) pdf.addPage()
    pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, 210, 297)
  })
  pdf.save(`qrfood-order-${order.id}-receipt.pdf`)
}

function createPage(pageNumber, order, continuation = false) {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Could not create the receipt. Please try again on this device.')

  context.fillStyle = '#f6f8f5'
  context.fillRect(0, 0, WIDTH, HEIGHT)
  context.fillStyle = '#276b50'
  context.fillRect(0, 0, 18, HEIGHT)

  context.fillStyle = '#276b50'
  roundedRect(context, MARGIN, 92, 82, 82, 24)
  context.fill()
  context.fillStyle = '#ffffff'
  context.font = '800 31px system-ui, -apple-system, "Segoe UI", sans-serif'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText('QR', MARGIN + 41, 133)
  context.textBaseline = 'top'

  context.textAlign = 'left'
  context.fillStyle = '#1c2b23'
  context.font = '800 43px system-ui, -apple-system, "Segoe UI", sans-serif'
  context.fillText('QR FOOD', MARGIN + 105, 94)
  context.fillStyle = '#6b7b71'
  context.font = '600 23px system-ui, -apple-system, "Segoe UI", sans-serif'
  context.fillText('ORDER · TRACK · ENJOY', MARGIN + 108, 151)
  context.textAlign = 'right'
  context.fillStyle = '#276b50'
  context.font = '800 30px system-ui, -apple-system, "Segoe UI", sans-serif'
  context.fillText(continuation ? 'RECEIPT · CONTINUED' : 'PAYMENT RECEIPT', WIDTH - MARGIN, 111)
  if (continuation) {
    context.fillStyle = '#6b7b71'
    context.font = '500 24px system-ui, -apple-system, "Segoe UI", sans-serif'
    context.fillText(`Page ${pageNumber}`, WIDTH - MARGIN, 154)
  }

  const page = { canvas, context, y: 0 }
  if (!continuation) {
    roundedRect(context, MARGIN, 220, WIDTH - MARGIN * 2, 280, 28)
    context.fillStyle = '#ffffff'
    context.fill()
    context.strokeStyle = '#dfe8e1'
    context.lineWidth = 2
    context.stroke()

    drawLabelValue(context, 'ORDER', `#${order.id}`, MARGIN + 35, 253, 430)
    drawLabelValue(context, 'PLACED', formatDate(order.createdAt), MARGIN + 600, 253, 420)
    drawLabelValue(context, 'CUSTOMER', order.customerName, MARGIN + 35, 365, 430)
    drawLabelValue(context, 'PAYMENT', order.paymentStatus, MARGIN + 600, 365, 420)
  } else {
    context.fillStyle = '#6b7b71'
    context.font = '500 26px system-ui, -apple-system, "Segoe UI", sans-serif'
    context.textAlign = 'left'
    context.fillText('Order item details continue on this page.', MARGIN, 215)
  }
  return page
}

function drawTableHeading(context, y) {
  context.fillStyle = '#e8f0ea'
  roundedRect(context, MARGIN, y, WIDTH - MARGIN * 2, 68, 16)
  context.fill()
  context.fillStyle = '#43584b'
  context.font = '700 24px system-ui, -apple-system, "Segoe UI", sans-serif'
  context.textAlign = 'left'
  context.fillText('ITEM', MARGIN + 22, y + 22)
  context.textAlign = 'right'
  context.fillText('AMOUNT', WIDTH - MARGIN - 22, y + 22)
}

function drawSummary(context, y, order) {
  context.strokeStyle = '#d9e3dc'
  context.beginPath()
  context.moveTo(MARGIN, y)
  context.lineTo(WIDTH - MARGIN, y)
  context.stroke()

  context.fillStyle = '#6b7b71'
  context.font = '500 25px system-ui, -apple-system, "Segoe UI", sans-serif'
  context.textAlign = 'left'
  context.fillText(`Payment status: ${order.paymentStatus}`, MARGIN, y + 25)
  context.fillText(`Paid at: ${formatDate(order.paidAt)}`, MARGIN, y + 68)

  context.fillStyle = '#1c2b23'
  context.font = '700 32px system-ui, -apple-system, "Segoe UI", sans-serif'
  context.textAlign = 'right'
  context.fillText('TOTAL PAID', WIDTH - MARGIN - 220, y + 29)
  context.fillStyle = '#276b50'
  context.font = '800 38px system-ui, -apple-system, "Segoe UI", sans-serif'
  context.fillText(formatPrice(order.total), WIDTH - MARGIN, y + 68)

  context.textAlign = 'center'
  context.fillStyle = '#849188'
  context.font = '500 22px system-ui, -apple-system, "Segoe UI", sans-serif'
  context.fillText('Thank you. Keep this receipt for your records.', WIDTH / 2, HEIGHT - 100)
}

function drawLabelValue(context, label, value, x, y, maxWidth) {
  context.fillStyle = '#718077'
  context.font = '700 20px system-ui, -apple-system, "Segoe UI", sans-serif'
  context.textAlign = 'left'
  context.fillText(label, x, y)
  context.fillStyle = '#1c2b23'
  context.font = '600 28px system-ui, -apple-system, "Segoe UI", sans-serif'
  context.textBaseline = 'top'
  wrapText(context, value, maxWidth).slice(0, 2).forEach((line, index) => {
    context.fillText(line, x, y + 30 + index * 34)
  })
}

function wrapText(context, value, maxWidth) {
  const lines = []
  let line = ''
  for (const character of String(value)) {
    const next = line + character
    if (line && context.measureText(next).width > maxWidth) {
      lines.push(line)
      line = character
    } else {
      line = next
    }
  }
  if (line) lines.push(line)
  return lines
}

function roundedRect(context, x, y, width, height, radius) {
  context.beginPath()
  context.moveTo(x + radius, y)
  context.lineTo(x + width - radius, y)
  context.quadraticCurveTo(x + width, y, x + width, y + radius)
  context.lineTo(x + width, y + height - radius)
  context.quadraticCurveTo(x + width, y + height, x + width - radius, y + height)
  context.lineTo(x + radius, y + height)
  context.quadraticCurveTo(x, y + height, x, y + height - radius)
  context.lineTo(x, y + radius)
  context.quadraticCurveTo(x, y, x + radius, y)
  context.closePath()
}
