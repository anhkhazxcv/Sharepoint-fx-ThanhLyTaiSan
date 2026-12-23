import * as React from 'react';
import { HashRouter } from 'react-router-dom';
import { createTheme, ThemeProvider } from '@fluentui/react';
import type { IThanhLyTaiSanProps } from './IThanhLyTaiSanProps';
import { useAvailableHeight } from './hooks/useAvailableHeight';
import { OrderWorkspace } from './OrderWorkspace';
import { ToastProvider } from './ToastProvider';
import { MAG_FONT_FAMILY } from './magFonts';
import styles from './ThanhLyTaiSan.module.scss';

const magFluentTheme = createTheme({
  defaultFontStyle: {
    fontFamily: MAG_FONT_FAMILY
  },
  // Khớp $primary-*, $text-* trong design-system: không để lộ màu xanh mặc định của Fluent
  palette: {
    themePrimary: '#7B4C2C',
    themeDarkAlt: '#5C3D2E',
    themeDark: '#5C3D2E',
    themeDarker: '#5C3D2E',
    themeSecondary: '#7B4C2C',
    themeTertiary: '#B08558',
    themeLight: '#F5EBE0',
    themeLighter: '#F5EBE0',
    themeLighterAlt: '#FCF9F5',
    neutralPrimary: '#1C1510',
    neutralSecondary: '#6B5A4A'
  }
});

export default function ThanhLyTaiSan(props: IThanhLyTaiSanProps): React.ReactElement<IThanhLyTaiSanProps> {
  const rootRef = React.useRef<HTMLElement>(null);
  const availableHeight: number = useAvailableHeight(rootRef);

  return (
    <ThemeProvider theme={magFluentTheme}>
      <ToastProvider>
        <section
          ref={rootRef}
          className={`${styles.thanhLyTaiSan} ${props.hasTeamsContext ? styles.teams : ''}`}
          style={{ '--phvb-available-height': availableHeight + 'px' } as React.CSSProperties}
        >
          <HashRouter>
            <OrderWorkspace
              userDisplayName={props.userDisplayName}
              userEmail={props.userEmail}
              userPhotoUrl={props.userPhotoUrl}
              spHttpClient={props.spHttpClient}
              siteUrl={props.siteUrl}
              powerAutomateEmailUrl={props.powerAutomateEmailUrl}
            />
          </HashRouter>
        </section>
      </ToastProvider>
    </ThemeProvider>
  );
}
