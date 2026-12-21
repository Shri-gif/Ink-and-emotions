READORA — Digital E-Book Store

Read • Learn • Grow

READORA is a digital e-book selling platform built with HTML, CSS, JavaScript and Supabase.

The platform allows customers to explore books, preview the first five pages, purchase e-books and access their purchased library.

---

1. Project Features

Customer Website

- Responsive homepage
- Browse all available e-books
- Search and category filters
- Individual book detail pages
- Free preview of the first five pages
- Customer registration and login
- Secure e-book checkout
- Online payment integration
- Personal My Library section
- Secure purchased-book downloads
- Contact form

Admin Panel

- Admin authentication
- Dashboard with revenue statistics
- Add, edit and delete books
- Upload book covers and PDF files
- Automatic five-page preview generation
- Customer management
- Order management
- Payment records
- Store settings

---

2. Technology Stack

Technology| Purpose
HTML5| Website structure
CSS3| Website design
JavaScript| Frontend functionality
Supabase| Database and authentication
Supabase Storage| Book and image storage
Supabase Edge Functions| Secure backend operations
Razorpay| Initial payment gateway
PDF.js| Book preview
PDF-lib| Preview PDF generation
GitHub Pages| Website hosting

---

3. Project Structure

ebook-store/
│
├── index.html
├── books.html
├── book-details.html
├── login.html
├── register.html
├── my-library.html
├── checkout.html
├── payment-success.html
├── payment-failed.html
├── about.html
├── contact.html
│
├── admin/
│   ├── index.html
│   ├── login.html
│   ├── dashboard.html
│   ├── books.html
│   ├── add-book.html
│   ├── edit-book.html
│   ├── customers.html
│   ├── orders.html
│   ├── payments.html
│   └── settings.html
│
├── css/
│   ├── style.css
│   ├── responsive.css
│   ├── auth.css
│   ├── book-details.css
│   ├── library.css
│   └── admin.css
│
├── js/
│   ├── supabase.js
│   ├── config.js
│   ├── auth.js
│   ├── navigation.js
│   ├── books.js
│   ├── book-details.js
│   ├── preview.js
│   ├── library.js
│   ├── checkout.js
│   ├── payment.js
│   ├── customer.js
│   │
│   └── admin/
│       ├── admin-auth.js
│       ├── dashboard.js
│       ├── book-management.js
│       ├── book-upload.js
│       ├── customer-management.js
│       ├── order-management.js
│       ├── payment-management.js
│       └── settings.js
│
├── assets/
│   ├── logo.png
│   ├── favicon.ico
│   ├── images/
│   └── icons/
│
├── database/
│   ├── 001_initial_schema.sql
│   ├── 002_admin_users.sql
│   ├── 003_storage_policies.sql
│   ├── 004_rls_policies.sql
│   ├── 005_payment_functions.sql
│   └── 006_dashboard_views.sql
│
├── supabase/
│   └── functions/
│       ├── create-payment/
│       ├── verify-payment/
│       ├── payment-webhook/
│       └── generate-download/
│
├── .gitignore
└── README.md

---

4. Installation and Configuration

Step 1 — Clone Repository

git clone YOUR_GITHUB_REPOSITORY_URL
cd ebook-store

Step 2 — Configure Supabase

1. Create a Supabase project.
2. Open Project Settings → API.
3. Copy the Project URL.
4. Copy the public anon/publishable key.
5. Configure both values inside:

js/supabase.js

Never put the Supabase Service Role Key in frontend JavaScript.

Step 3 — Configure Database

Run the SQL files inside Supabase SQL Editor in this order:

1. "001_initial_schema.sql"
2. "002_admin_users.sql"
3. "003_storage_policies.sql"
4. "004_rls_policies.sql"
5. "005_payment_functions.sql"
6. "006_dashboard_views.sql"

Run each file only after the previous file completes successfully.

Step 4 — Configure Storage

Required Supabase Storage buckets:

Bucket| Access
book-covers| Public
book-previews| Public
purchased-books| Private

Purchased e-book PDFs must never be publicly accessible.

Step 5 — Configure Payment Gateway

Initial payment provider: Razorpay.

Configure payment credentials through secure Supabase Edge Function secrets.

Never expose Razorpay Secret Key in frontend JavaScript.

Step 6 — Deploy Edge Functions

Deploy the following functions:

- create-payment
- verify-payment
- payment-webhook
- generate-download

Payment verification and book-access creation must happen server-side.

Step 7 — Deploy Website

1. Push the project to GitHub.
2. Open repository Settings.
3. Select Pages.
4. Choose the deployment branch and root folder.
5. Save and wait for deployment.

---

5. Payment Security

READORA follows server-side payment verification.

- Never trust payment success URL parameters.
- Verify payment signatures on the server.
- Verify payment amount and order reference.
- Handle duplicate webhook events safely.
- Grant book access only after verified payment.
- Generate temporary signed download URLs.
- Keep purchased PDFs inside private storage.

---

6. Book Publishing Workflow

1. Admin logs in.
2. Admin opens Add Book.
3. Enters book information and pricing.
4. Uploads the cover image.
5. Uploads the complete PDF.
6. System generates a five-page preview.
7. Admin publishes the book.
8. Customers can browse and purchase it.

---

7. Important Notes

- READORA is currently a project placeholder brand.
- Support email and contact details must be configured before launch.
- Legal pages, including Terms and Privacy Policy, must be added before public launch.
- Supabase database, RLS, Storage and Edge Functions must be configured before testing purchases.
- Payment gateway integration must be tested before accepting real payments.

---

8. Future Expansion

- International payment gateways
- Multi-currency support
- Coupon and discount system
- Affiliate programme
- Advanced sales analytics
- Author accounts
- Self-publishing marketplace
- Mobile application

---

READORA — Read More. Learn More. Grow More.
