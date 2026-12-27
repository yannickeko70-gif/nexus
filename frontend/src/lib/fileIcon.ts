import {
  faFile,
  faFileAudio,
  faFileCsv,
  faFileExcel,
  faFileLines,
  faFilePdf,
  faFilePowerpoint,
  faFileVideo,
  faFileWord,
  faFileZipper,
} from '@fortawesome/free-solid-svg-icons'

const ICONS = {
  pdf: faFilePdf,
  doc: faFileWord,
  docx: faFileWord,
  odt: faFileWord,
  xls: faFileExcel,
  xlsx: faFileExcel,
  ods: faFileExcel,
  csv: faFileCsv,
  ppt: faFilePowerpoint,
  pptx: faFilePowerpoint,
  odp: faFilePowerpoint,
  zip: faFileZipper,
  txt: faFileLines,
  mp3: faFileAudio,
  wav: faFileAudio,
  m4a: faFileAudio,
  ogg: faFileAudio,
  mp4: faFileVideo,
  webm: faFileVideo,
}

/** Icône qui correspond au type du fichier. */
export const fileIcon = (file: { name: string }) => ICONS[file.name.split('.').pop()?.toLowerCase() as keyof typeof ICONS] ?? faFile
