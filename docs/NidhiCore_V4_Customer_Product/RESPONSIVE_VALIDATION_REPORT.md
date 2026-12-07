# Customer shell responsive verification

Playwright ran Chromium against a local Nidhi customer profile with migrated synthetic MySQL data. The test used a company superadmin with checker authority and switched to that user's second branch before measuring the page.

| Viewport width | Measured document width | Dashboard evidence |
| --- | --- | --- |
| 1920 px | 1920 px | [Desktop](evidence/customer-shell/dashboard-1920.png) |
| 1440 px | 1440 px | [Desktop](evidence/customer-shell/dashboard-1440.png) |
| 1280 px | 1280 px | [Laptop](evidence/customer-shell/dashboard-1280.png) |
| 1024 px | 1024 px | [Tablet](evidence/customer-shell/dashboard-1024.png) |
| 768 px | 768 px | [Tablet](evidence/customer-shell/dashboard-768.png) |
| 390 px | 390 px | [Mobile](evidence/customer-shell/dashboard-390.png) |
| 320 px | 320 px | [Mobile](evidence/customer-shell/dashboard-320.png) |

The desktop collapse preference persisted across reload. The [320 px drawer](evidence/customer-shell/drawer-320.png) opened from the menu and closed with Escape. This verification applies to the current dashboard and its shell. Each operational listing, form, dialog, report and receipt still needs its own responsive test when implemented.
