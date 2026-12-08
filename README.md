# FoundIt — Campus Lost & Found

**Problem:** Students and staff lose items on campus and have no single place to report, search, and recover them, so lost items rarely reach their owners.

**Solution:** One campus board to report lost or found items, search and filter them, claim an item, and mark it recovered.

## Features
- Report lost or found items (category, location, date, description, contact)
- Live search plus type, category and "hide recovered" filters
- Claim with proof of ownership, then mark items recovered
- Data saved in the browser (localStorage). This is frontend only.

## Validation Challenge: prevent invalid or empty input
- Required fields are enforced. Whitespace-only input counts as empty.
- Minimum lengths. Item name and location must contain letters.
- The date can't be in the future or more than a year old.
- Contact must be a valid email or a 10-digit phone number.
- Errors show inline per field, plus a summary. The first invalid field gets focus.
- Fields re-check as you type and on blur.
- Duplicate open reports are blocked.

## Run
Open `index.html` in a browser. No build step.

Tech: HTML, CSS, vanilla JavaScript.
