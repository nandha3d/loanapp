# Customer shell accessibility verification

Chromium exercised the local shell using the labeled branch selector, mobile menu and accessible sign-out control. The current dashboard link exposes its active state through `aria-current`. Menu state exposes `aria-expanded`. Decorative Material Icons are hidden from assistive technology.

- The mobile menu opened at 320 px and Escape closed the drawer and returned focus to the menu control.
- The collapsed desktop navigation retained its state across reload and could be expanded with the keyboard.
- The dashboard stayed within the viewport at every required width tested. The language selector rendered all six supported locales at 320 px.

Screen-reader testing, formal contrast measurement, and component accessibility for future financial workflows remain open. This report records the interactions exercised on the shell and dashboard.
