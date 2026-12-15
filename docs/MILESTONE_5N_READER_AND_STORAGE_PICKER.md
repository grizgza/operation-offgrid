# Milestone 5N — Books Reader Usability and Storage Picker Consistency

## Result

The Books & Documents library opens a dedicated reading view at a document URL. The grid is absent from the active reading view, and the opening state appears immediately. The reader shows the title, available author, Back to Library, fullscreen and format-specific controls. Direct links use the existing document ID and the local document API.

Back and browser history preserve the search, filters, sorting, view, loaded pages and scroll position. The browser keeps a tab-scoped copy of the library view state for history restoration. Returning does not rescan the library. Document files and reading positions remain in the existing storage and SQLite systems.

## Reader controls

Foliate remains the EPUB renderer. New sessions default to pagination, with a continuous option and saved browser preferences for layout, font scale and reading colors. Previous and Next use Foliate navigation. Arrow keys work in the reader and its content frame, while margin taps are limited to paginated reading and avoid links and selections. Foliate handles horizontal touch swipes. Chapter labels and renderer percentages provide progress without invented fixed page counts.

PDF.js remains the PDF renderer. Page buttons, page entry, total pages, zoom, search and the existing PDF.js outline are available. Both readers retain local assets, document security policy and existing reading-position records.

## Storage cause and correction

The legacy ROM migration derived the card root from the verified Termux external alias and inspected its top-level ROMS directory. The general picker browsed the alias's app-specific directory and allowed only its NOMAD-Shared subtree. These were different filesystem boundaries. The existing ROMS entry therefore did not demonstrate that other card-root folders had been checked by the picker.

On the Moto, Termux could list `/storage/FF72-BBDE`, its Books folder and its ROMS folder. A disposable folder could also be created and read on that card. The picker now offers the verified card's shared folders and the existing OFFGRID-managed area separately. It accepts nested user folders independently of category names. Existing managed assignments and legacy ROM IDs remain intact.

Access still depends on Android's per-directory permissions. Android and private/system directories, hidden credentials, symlinks and paths leaving the selected boundary remain excluded. A denied or disconnected volume reports an error and never redirects writes. No Android permissions were changed. A folder selected for a service does not grant File Manager authorization or add a Copyparty share. File Manager authorization still requires its separate confirmation.

## Verification

- Typecheck and production build passed. The focused document and storage suites passed 15/15, including nested card selection, legacy managed roots, traversal and symlink protection, disconnected storage and independent authorization.
- Mac Chrome over LAN displayed the reader at 390, 768 and 1280 CSS pixels in light and dark themes without horizontal document overflow. Screenshots below use disposable illustrated EPUB content.
- Moto Chrome opened the SD-hosted EPUB and PDF. Back restored the search. EPUB Next, chapter selection, Android-injected touch swipe and arrow-key navigation changed the renderer location. PDF page navigation and outline selection reached page 2. Fullscreen entry and exit passed.
- With Wi-Fi and mobile data disabled and no active default network, cache-bypassed localhost navigation reopened the PDF at page 2 and the EPUB advanced offline. A normal OFFGRID restart retained both saved positions.
- The physical picker returned the card's Books and ROMS entries, allowed the disposable folder to be assigned to Documents and Music, and rejected Android browsing. The temporary assignment did not authorize File Manager access. Original storage configuration was restored after testing.
- The checksum-verified final application revision is `7de53490228fa70faa669387f0df0feff6d21648`. Health returned HTTP 200 and SQLite integrity returned ok. The previous release and database backup remain available for rollback. No existing documents were moved or modified.
- Test documents, their SQLite records, temporary assignments, staged downloads and USB forwards were removed. Wi-Fi and mobile data were restored to on, with airplane mode off.

## Screenshots

| View | Light | Dark |
| --- | --- | --- |
| Mobile, 390px | ![Mobile light](images/milestone-5n-reader-390-light.png) | ![Mobile dark](images/milestone-5n-reader-390-dark.png) |
| Desktop, 1280px | ![Desktop light](images/milestone-5n-reader-1280-light.png) | ![Desktop dark](images/milestone-5n-reader-1280-dark.png) |

## Limits

Android touch was exercised through device input injection. Physical iPhone testing was not available. Other cards and protected Android directories may have different access restrictions. Physical card removal and reinsertion were not tested. Reading-position saves are debounced during active reading, so an abrupt browser termination can lose the most recent unsaved movement.
