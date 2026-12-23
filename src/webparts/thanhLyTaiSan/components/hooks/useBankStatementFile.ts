import * as React from 'react';
import { readBankStatementFile, type IBankStatementParseResult } from '../domain/bankStatementParser';

export const STATEMENT_FILE_EXTENSIONS: string[] = ['.xls', '.xlsx'];

export interface IBankStatementFile {
  parseResult: IBankStatementParseResult | undefined;
  fileName: string;
  fileError: string;
  isReading: boolean;
  handleFile: (file: File | undefined) => void;
  resetFile: () => void;
}

/** Đọc file sao kê ngay trên máy người dùng, không tải lên đâu cả. */
export function useBankStatementFile(): IBankStatementFile {
  const [parseResult, setParseResult] = React.useState<IBankStatementParseResult | undefined>(undefined);
  const [fileName, setFileName] = React.useState<string>('');
  const [isReading, setIsReading] = React.useState<boolean>(false);
  const [fileError, setFileError] = React.useState<string>('');

  function handleFile(file: File | undefined): void {
    if (!file) {
      return;
    }
    const lowerName: string = file.name.toLowerCase();
    if (!STATEMENT_FILE_EXTENSIONS.some((extension: string): boolean => lowerName.slice(-extension.length) === extension)) {
      setFileError('Chỉ nhận file Excel (.xls, .xlsx).');
      return;
    }

    setIsReading(true);
    setFileError('');
    setFileName(file.name);
    readBankStatementFile(file)
      .then((parsed: IBankStatementParseResult): void => {
        setParseResult(parsed);
        setFileError(parsed.errorMessage);
      })
      .catch((error: Error): void => {
        // eslint-disable-next-line no-console
        console.error('Không thể đọc file sao kê', error);
        setParseResult(undefined);
        setFileError('Không đọc được file. Hãy dùng file Excel tải từ Internet Banking.');
      })
      .then(
        (): void => setIsReading(false),
        (): undefined => undefined
      );
  }

  function resetFile(): void {
    setParseResult(undefined);
    setFileName('');
    setFileError('');
  }

  return { parseResult, fileName, fileError, isReading, handleFile, resetFile };
}
