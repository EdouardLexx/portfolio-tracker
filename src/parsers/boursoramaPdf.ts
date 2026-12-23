import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { ParseResult } from '../types'
import { parseBoursoramaNotice } from './boursoramaNotice'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

export async function extractPdfText(file: File): Promise<string> {
  const data = new Uint8Array(await file.arrayBuffer())
  const doc = await pdfjs.getDocument({ data }).promise

  const pages: string[] = []
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    const text = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
    pages.push(text)
  }
  doc.cleanup()

  return pages.join('\n')
}

export async function parseBoursoramaPdf(file: File): Promise<ParseResult> {
  try {
    const text = await extractPdfText(file)
    return parseBoursoramaNotice(text, file.name)
  } catch (err) {
    return {
      transactions: [],
      warnings: [
        `${file.name} : lecture du PDF impossible (${
          err instanceof Error ? err.message : 'erreur inconnue'
        }).`,
      ],
    }
  }
}
