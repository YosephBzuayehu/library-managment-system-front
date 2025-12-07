

// /* Modern SPA script for LMS */
document.addEventListener('DOMContentLoaded', () => {
  // Storage keys
  const KEY_BOOKS = 'lms_books_v1';
  const KEY_BORROWS = 'lms_borrows_v1';
  const KEY_RESERVES = 'lms_reserves_v1';
  const KEY_ACTIVITY = 'lms_activity_v1';
  const KEY_USERS = 'lms_users_v1';

  // Elements
  const pages = document.querySelectorAll('.page');
  const navItems = document.querySelectorAll('.nav-item');
  const booksTableBody = document.querySelector('#booksTable tbody');
  const addBookBtn = document.getElementById('addBookBtn');
  const bookModal = document.getElementById('bookModal');
  const modalTitle = document.getElementById('modalTitle');
  const bookForm = document.getElementById('bookForm');
  const searchBookInput = document.getElementById('searchBook');
  const searchTop = document.getElementById('searchTop');
  // Users elements (may not exist in older pages)
  const usersTableBody = document.querySelector('#usersTable tbody');
  const showUserFormBtn = document.getElementById('showUserFormBtn');
  const userModal = document.getElementById('userModal');
  const userForm = document.getElementById('userForm');
  const cancelUserForm = document.getElementById('cancelUserForm');

  // Data - START WITH EMPTY ARRAYS
  let books = load(KEY_BOOKS) || [];
  let borrows = load(KEY_BORROWS) || [];
  let reserves = load(KEY_RESERVES) || [];
  let activityLog = load(KEY_ACTIVITY) || [];
  let users = load(KEY_USERS) || [];
  
  // Clear all data on first load (to ensure fresh start)
  function clearAllDataOnFirstLoad() {
    // Check if this is first load or we want fresh data
    const firstLoadKey = 'lms_first_load';
    const isFirstLoad = !localStorage.getItem(firstLoadKey);
    
    if (isFirstLoad) {
      // Clear all data
      books = [];
      borrows = [];
      reserves = [];
      activityLog = [];
      
      // Save empty arrays
      save(KEY_BOOKS, books);
      save(KEY_BORROWS, borrows);
      save(KEY_RESERVES, reserves);
      save(KEY_ACTIVITY, activityLog);
      
      // Mark as loaded
      localStorage.setItem(firstLoadKey, 'true');
      
      // Add initial system activity
      logActivity('system', 'Library Management System started fresh', { action: 'system_start' });
    }
  }

  // Call this on initial load
  clearAllDataOnFirstLoad();

  let chartInstance = null;
  // borrow filter state (user)
  let borrowFilterUser = null;

  // Activity logging helper
  function logActivity(type, message, meta){
    const entry = {id: Date.now() + Math.random(), type, message, meta: meta||null, ts: new Date().toISOString()};
    activityLog.push(entry);
    // keep last 200 entries to avoid growth
    if(activityLog.length > 200) activityLog = activityLog.slice(-200);
    save(KEY_ACTIVITY, activityLog);
    
    // Update dashboard recent activity immediately
    updateDashboardRecentActivity();
    updateOverdueReport();
    // Ensure dashboard counts reflect the new activity (reserved/overdue etc.)
    try{ updateDashboard(); }catch(e){/* ignore if not ready */}
  }

  // Navigation - delegated handler with keyboard support
  const navList = document.querySelector('.sidebar nav ul');
  // Show a page and keep nav state in sync. Uses location.hash for deep-linking.
  function showPageAndActivate(page){
    if(!page) return;
    // If the section doesn't exist, warn and return
    const target = document.getElementById(page);
    if(!target){ console.warn('No page element found for', page); return; }

    // deactivate pages and activate the requested one
    pages.forEach(p => p.classList.remove('active'));
    target.classList.add('active');

    // keep nav items in sync
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    const navMatch = document.querySelector('.nav-item[data-page="' + page + '"]');
    if(navMatch) navMatch.classList.add('active');

    // call page-specific renderers
    if(page === 'analytics') renderAnalytics();
    if(page === 'users') renderUsers();

    // update URL hash without scrolling
    try{ history.replaceState(null, '', '#' + page); }catch(e){ location.hash = page; }

    // close mobile sidebar on small screens
    if(window.innerWidth <= 900 && sidebar && sidebar.classList.contains('mobile-open')){
      sidebar.classList.remove('mobile-open');
    }
  }

  function activateNavItem(li){ if(li && li.dataset && li.dataset.page) showPageAndActivate(li.dataset.page); }

  if(navList){
    // make items focusable
    navList.querySelectorAll('.nav-item').forEach(n => n.setAttribute('tabindex','0'));

    // click delegation
    navList.addEventListener('click', (e)=>{
      const li = e.target.closest('.nav-item'); if(!li) return; activateNavItem(li);
    });

    // keyboard navigation (Enter/Space)
    navList.addEventListener('keydown', (e)=>{
      const li = e.target.closest('.nav-item'); if(!li) return;
      if(e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar'){
        e.preventDefault(); activateNavItem(li);
      }
    });

    // Close mobile sidebar after clicking a nav item on small screens only
    navList.addEventListener('click', (e) => {
      const li = e.target.closest('.nav-item'); if(!li) return;
      // small delay to allow navigation handler to run first
      setTimeout(()=>{
        try{
          if(window.innerWidth <= 900){
            const sb = document.querySelector('.sidebar');
            if(sb && sb.classList.contains('mobile-open')){
              sb.classList.remove('mobile-open');
            }
            // update toggle button aria-expanded for accessibility
            try{ if(toggleSidebarBtn) toggleSidebarBtn.setAttribute('aria-expanded', 'false'); }catch(e){}
          }
        }catch(err){/* ignore */}
      }, 80);
    });
  } else {
    // fallback for environments without navList
    navItems.forEach(li => {
      li.setAttribute('tabindex', '0');
      li.addEventListener('click', ()=> activateNavItem(li));
      li.addEventListener('keydown', (ev)=>{
        if(ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Spacebar'){
          ev.preventDefault(); activateNavItem(li);
        }
      });
    });
  }

  // Extra safety: attach direct click handlers to each nav-item (fallback)
  try{
    navItems.forEach(li => {
      // avoid adding duplicate handlers
      if(!li.dataset._hasDirectClick){
        li.addEventListener('click', ()=> activateNavItem(li));
        li.dataset._hasDirectClick = '1';
      }
    });
  }catch(err){
    console.error('Failed to attach direct nav-item handlers', err);
  }

  // Universal handler: any element with `data-page` should navigate to that page when clicked
  try{
    document.querySelectorAll('[data-page]').forEach(el => {
      if(el.dataset._hasUniversal){ return; }
      el.setAttribute('tabindex', el.getAttribute('tabindex') || '0');
      el.addEventListener('click', (e)=>{
        const page = el.dataset.page;
        const targetNav = document.querySelector(`.nav-item[data-page="${page}"]`);
        if(targetNav) activateNavItem(targetNav);
        else showPage(page);
      });
      el.addEventListener('keydown', (e)=>{
        if(e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar'){
          e.preventDefault();
          el.click();
        }
      });
      el.dataset._hasUniversal = '1';
    });
  }catch(err){
    console.error('Failed to attach universal data-page handlers', err);
  }

  function showPage(pageId){
    pages.forEach(p => p.classList.remove('active'));
    const el = document.getElementById(pageId);
    if(el) el.classList.add('active');
  }

  // Sidebar toggle
  const toggleSidebarBtn = document.getElementById('toggleSidebar');
  toggleSidebarBtn && toggleSidebarBtn.addEventListener('click', () => {
    const sb = document.querySelector('.sidebar');
    const hdr = document.querySelector('.univ-header');
    if(!sb) return;

    // If sidebar was hidden by "full-page" hideSidebarForFullPage(), show it again
    if(sb.style.display === 'none'){
      showSidebarFromHidden();
      try{ toggleSidebarBtn.setAttribute('aria-expanded', 'true'); }catch(e){}
      return;
    }

    // On small screens toggle the overlay (mobile-open)
    if(window.innerWidth <= 900){
      sb.classList.toggle('mobile-open');
      // ensure collapsed flag isn't applied while mobile overlay is visible
      if(sb.classList.contains('mobile-open')) sb.classList.remove('collapsed');
      if(!sb.classList.contains('mobile-open')){
        // ensure tabindex cleanup
        const firstNav = sb.querySelector('.nav-item[tabindex]'); if(firstNav) firstNav.removeAttribute('tabindex');
      }
      try{ toggleSidebarBtn.setAttribute('aria-expanded', String(sb.classList.contains('mobile-open'))); }catch(e){}
      return;
    }

    // Desktop: toggle collapsed (icons-only) state
    const willCollapse = !sb.classList.contains('collapsed');
    sb.classList.toggle('collapsed');
    if(willCollapse){ sb.classList.remove('mobile-open'); }
    if(hdr) hdr.classList.toggle('collapsed');
    const expanded = sb.classList.contains('collapsed') ? 'false' : 'true';
    try{ toggleSidebarBtn.setAttribute('aria-expanded', expanded); }catch(e){}
  });

  // Clicking an icon should expand/collapse the sidebar and navigate.
  try{
    const sidebar = document.querySelector('.sidebar');
    sidebar && sidebar.addEventListener('click', (e) => {
      const icon = e.target.closest('.nav-icon');
      if(!icon) return;
      const li = icon.closest('.nav-item');
      if(!li) return;

      const isMobile = window.innerWidth <= 900;
      const hdr = document.querySelector('.univ-header');

      if(isMobile){
        // Mobile: toggle overlay mobile-open (slide-in) and navigate
        if(!sidebar.classList.contains('mobile-open')){
          sidebar.classList.add('mobile-open');
          // ensure collapsed state isn't applied when mobile-open
          sidebar.classList.remove('collapsed');
          if(hdr) hdr.classList.remove('collapsed');
        } else {
          sidebar.classList.remove('mobile-open');
        }
      } else {
        // Desktop: toggle collapsed state (icons-only)
        if(sidebar.classList.contains('collapsed')){
          sidebar.classList.remove('collapsed');
          if(hdr) hdr.classList.remove('collapsed');
        } else {
          sidebar.classList.add('collapsed');
          if(hdr) hdr.classList.add('collapsed');
        }
      }

      // Update aria-expanded on toggle button to reflect current state
      try{ if(toggleSidebarBtn) toggleSidebarBtn.setAttribute('aria-expanded', String(!sidebar.classList.contains('collapsed'))); }catch(e){}

      // Activate nav item (navigate)
      try{ activateNavItem(li); }catch(err){ /* ignore if not available */ }
    });
  }catch(e){ /* ignore */ }

  // Modal helpers
  function openBookModal(editIsbn){
    bookForm.dataset.edit = editIsbn || '';
    if(editIsbn){
      modalTitle.innerText = 'Edit Book';
      const b = books.find(x => x.isbn === editIsbn);
      if(b){
        bookForm.bookTitle.value = b.title;
        bookForm.bookAuthor.value = b.author;
        bookForm.bookPublisher.value = b.publisher;
        bookForm.bookISBN.value = b.isbn;
        bookForm.bookCategory.value = b.category;
        bookForm.bookCopies.value = b.copies;
        bookForm.bookStatus.value = b.status || 'available';
        // Do not allow editing ISBN once created
        try{ bookForm.bookISBN.disabled = true; bookForm.bookISBN.title = 'ISBN cannot be changed once set'; }catch(e){}
      }
    } else {
      modalTitle.innerText = 'Add Book';
      bookForm.reset();
      // Set default status to "available"
      bookForm.bookStatus.value = 'available';
      try{ bookForm.bookISBN.disabled = false; bookForm.bookISBN.title = ''; }catch(e){}
    }
    bookModal.classList.add('open');
  }
  function closeBookModal(){ bookModal.classList.remove('open'); }

  // Generic close buttons - close the modal they belong to
  document.querySelectorAll('.close').forEach(el => el.addEventListener('click', () => {
    const m = el.closest('.modal'); if(m) m.classList.remove('open');
  }));
  // Click outside modal to close
  window.addEventListener('click', e => { if(e.target && e.target.classList && e.target.classList.contains('modal')) e.target.classList.remove('open'); });

  // Add/Open events
  addBookBtn && addBookBtn.addEventListener('click', () => openBookModal());

  // Mobile menu button - toggles sidebar on small devices
  const menuBtn = document.getElementById('menuBtn');
  const sidebar = document.querySelector('.sidebar');
  const mainContent = document.querySelector('.main-content');

  // Helpers to explicitly show/hide sidebar to provide "full page" view
  function hideSidebarForFullPage(){
    if(!sidebar) return;
    // hide visually and remove classes used for collapsed/mobile state
    sidebar.style.display = 'none';
    sidebar.classList.remove('mobile-open');
    sidebar.classList.remove('collapsed');
    // mark header (if needed) to expand
    const hdr = document.querySelector('.univ-header');
    if(hdr) hdr.classList.add('full-width');
    if(mainContent) mainContent.classList.add('full-width');
  }

  function showSidebarFromHidden(){
    if(!sidebar) return;
    // restore display (let CSS handle layout)
    sidebar.style.display = '';
    const hdr = document.querySelector('.univ-header');
    if(hdr) hdr.classList.remove('full-width');
    if(mainContent) mainContent.classList.remove('full-width');
  }
  menuBtn && menuBtn.addEventListener('click', () => {
    // If sidebar was hidden (full-page mode), show it again
    if(sidebar && sidebar.style.display === 'none'){
      showSidebarFromHidden();
      return;
    }

    if(window.innerWidth <= 900){
      // mobile behavior: open overlay sidebar (150px)
      if(sidebar){
        sidebar.classList.toggle('mobile-open');
        if(sidebar.classList.contains('mobile-open')){
          const firstNav = sidebar.querySelector('.nav-item');
          if(firstNav){ firstNav.setAttribute('tabindex','0'); firstNav.focus(); }
        } else {
          const firstNav = sidebar.querySelector('.nav-item[tabindex]');
          if(firstNav) firstNav.removeAttribute('tabindex');
        }
      }
    } else {
      // desktop behavior: collapse/expand sidebar
      document.querySelector('.sidebar').classList.toggle('collapsed');
      document.querySelector('.univ-header').classList.toggle('collapsed');
    }
  });

  // Ensure nav click closes mobile sidebar (small devices)
  navItems.forEach(li => li.addEventListener('click', () => {
    // existing handler above already activates pages; close sidebar on narrow screens
    if(window.innerWidth <= 900 && sidebar && sidebar.classList.contains('mobile-open')){
      sidebar.classList.remove('mobile-open');
    }
  }));

  // Close button inside sidebar
  const closeSidebarBtn = document.getElementById('closeSidebarBtn');
  closeSidebarBtn && closeSidebarBtn.addEventListener('click', () => {
    // hide sidebar and switch to full-page view
    try{ hideSidebarForFullPage(); }catch(e){
      // fallback: remove mobile-open and tabindex
      if(sidebar && sidebar.classList.contains('mobile-open')){
        sidebar.classList.remove('mobile-open');
        const firstNav = sidebar.querySelector('.nav-item[tabindex]'); if(firstNav) firstNav.removeAttribute('tabindex');
      }
    }
  });

  // Clicking outside the sidebar while mobile-open should close the sidebar
  document.addEventListener('click', (e) => {
    try{
      if(window.innerWidth > 900) return; // only for small screens
      const sb = document.querySelector('.sidebar'); if(!sb) return;
      if(!sb.classList.contains('mobile-open')) return;
      const clickedInside = !!e.target.closest('.sidebar');
      const isMenuBtn = !!e.target.closest('#menuBtn') || !!e.target.closest('#toggleSidebar');
      if(!clickedInside && !isMenuBtn){
        sb.classList.remove('mobile-open');
        try{ if(toggleSidebarBtn) toggleSidebarBtn.setAttribute('aria-expanded','false'); }catch(e){}
      }
    }catch(err){/* ignore */}
  });

  // Change Password page form handling (page-based)
  const passwordPageForm = document.getElementById('passwordPageForm');
  const cancelPasswordPage = document.getElementById('cancelPasswordPage');
  const clearDataBtn = document.getElementById('clearDataBtn');
  
  passwordPageForm && passwordPageForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const current = document.getElementById('currentPasswordPage').value.trim();
    const nw = document.getElementById('newPasswordPage').value.trim();
    const confirm = document.getElementById('confirmPasswordPage').value.trim();
    if(nw.length < 6){ alert('New password should be at least 6 characters.'); return; }
    if(nw !== confirm){ alert('New password and confirmation do not match.'); return; }
    // In a real app you'd call the backend API here.
    alert('Password changed successfully (mock).');
    passwordPageForm.reset();
    
    // Log password change activity
    logActivity('password_change', 'Admin changed password', { action: 'password_update' });
    
    // optionally navigate back to dashboard
    document.querySelectorAll('.nav-item').forEach(n=>n.classList.remove('active'));
    const dash = document.querySelector('.nav-item[data-page="dashboard"]'); if(dash) dash.classList.add('active');
    showPageAndActivate('dashboard');
    if(sidebar && sidebar.classList.contains('mobile-open')) sidebar.classList.remove('mobile-open');
  });
  
  cancelPasswordPage && cancelPasswordPage.addEventListener('click', ()=>{
    passwordPageForm && passwordPageForm.reset();
    document.querySelectorAll('.nav-item').forEach(n=>n.classList.remove('active'));
    const dash = document.querySelector('.nav-item[data-page="dashboard"]'); if(dash) dash.classList.add('active');
    showPageAndActivate('dashboard');
    if(sidebar && sidebar.classList.contains('mobile-open')) sidebar.classList.remove('mobile-open');
  });

  // Clear Data button - clears ALL localStorage data
  clearDataBtn && clearDataBtn.addEventListener('click', ()=>{
    if(!confirm('Clear all activity  from local storage? This will reset  activity.')) return;
    
    // Log data clearance
    logActivity('system', 'activity  cleared by admin', { action: 'clear_all_data' });
    
    // remove keys
    // localStorage.removeItem(KEY_BOOKS);
    // localStorage.removeItem(KEY_BORROWS);
    // localStorage.removeItem(KEY_RESERVES);
    localStorage.removeItem(KEY_ACTIVITY);
    
    // reset in-memory variables to empty arrays
    // books = [];
    // borrows = [];
    // reserves = [];
    activityLog = [];
    
    // Add one log entry to show system was cleared
    logActivity('system', 'Library Management System initialized', { action: 'system_init' });
    
    // re-render UI
    renderBooks(); 
    renderBorrowList(); 
    renderReservations(); 
    renderRecentReturns(); 
    updateDashboard();
    
    alert('all activity cleared to System is now empty activity .');
  });

  // Logout link handling
  const logoutLink = document.getElementById('logoutLink');
  logoutLink && logoutLink.addEventListener('click', ()=>{
    if(!confirm('Are you sure you want to logout?')) return;
    
    // Log logout activity
    logActivity('auth', 'Admin logged out', { action: 'logout' });
    
    // Optionally clear auth info here. We don't remove book data.
    // Redirect to login page
    window.location.href = 'login.html';
  });

  // Book form submit (add or edit) - UPDATED TO HANDLE COMPLETE BOOK UPDATES
  bookForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = {
      title: bookForm.bookTitle.value.trim(),
      author: bookForm.bookAuthor.value.trim(),
      publisher: bookForm.bookPublisher.value.trim(),
      isbn: bookForm.bookISBN.value.trim(),
      category: bookForm.bookCategory.value.trim(),
      copies: Number(bookForm.bookCopies.value) || 1,
      status: bookForm.bookStatus.value || 'available'
    };

    const editIsbn = bookForm.dataset.edit;
    // If editing an existing book, force the ISBN to remain unchanged (do not allow updating ISBN)
    if(editIsbn){
      data.isbn = editIsbn;
    }
    
    if (editIsbn) {
      // Handle book update - update all related records
      const oldIsbn = editIsbn;
      const newIsbn = data.isbn;
      // Prevent changing ISBN to one that already exists on a different book
      if (newIsbn !== oldIsbn && books.find(b => b.isbn === newIsbn)) {
        alert('A book with this new ISBN already exists. Please use a unique ISBN.');
        return;
      }
      const oldBook = books.find(b => b.isbn === oldIsbn);
      
      // Find and update the book
      const idx = books.findIndex(b => b.isbn === oldIsbn);
      if (idx !== -1) {
        // Store old book data for comparison
        const oldTitle = oldBook.title;
        const oldAuthor = oldBook.author;
        
        // Update book
        books[idx] = data;
        
        // Update ALL related records if book information changed
        let recordsUpdated = false;
        
        // Update borrow records with new book information
        borrows.forEach(b => {
          if (b.isbn === oldIsbn) {
            b.isbn = newIsbn;
            // Update book title reference in borrow records if needed
            if (b.bookTitle === oldTitle) {
              b.bookTitle = data.title;
            }
            recordsUpdated = true;
          }
        });
        
        // Update reservation records
        reserves.forEach(r => {
          if (r.isbn === oldIsbn) {
            r.isbn = newIsbn;
            if (r.bookTitle === oldTitle) {
              r.bookTitle = data.title;
            }
            recordsUpdated = true;
          }
        });
        
        // Update activity log with new book information
        activityLog.forEach(a => {
          if (a.meta && a.meta.isbn === oldIsbn) {
            a.meta.isbn = newIsbn;
            // Update book title in meta if it exists
            if (a.meta.bookTitle === oldTitle) {
              a.meta.bookTitle = data.title;
            }
            // Update message to reflect new book info
            if (oldIsbn !== newIsbn) {
              a.message = a.message.replace(oldIsbn, newIsbn);
            }
            if (a.message.includes(oldTitle)) {
              a.message = a.message.replace(oldTitle, data.title);
            }
            recordsUpdated = true;
          }
        });
        
        // Also update book title/author in borrow/reserve records if they exist
        // Add book title to borrow records if not present
        borrows.forEach(b => {
          if (b.isbn === newIsbn && !b.bookTitle) {
            b.bookTitle = data.title;
            b.bookAuthor = data.author;
          }
        });
        
        // Add book title to reserve records if not present
        reserves.forEach(r => {
          if (r.isbn === newIsbn && !r.bookTitle) {
            r.bookTitle = data.title;
            r.bookAuthor = data.author;
          }
        });
        
        if (recordsUpdated) {
          save(KEY_BORROWS, borrows);
          save(KEY_RESERVES, reserves);
          save(KEY_ACTIVITY, activityLog);
        }
        
        // Log the update activity
        logActivity('book_update', 
          `Book updated: "${oldTitle}" → "${data.title}" (${oldIsbn} → ${newIsbn})`, 
          { 
            oldIsbn, newIsbn, 
            oldTitle, newTitle: data.title,
            oldAuthor, newAuthor: data.author,
            oldPublisher: oldBook.publisher, newPublisher: data.publisher
          }
        );
        
        alert(`Book updated successfully. ${recordsUpdated ? 'All related records have been updated.' : ''}`);
      }
    } else {
      // Add new book - prevent duplicate ISBN
      if (books.find(b => b.isbn === data.isbn)) {
        alert('A book with this ISBN already exists.');
        return;
      }
      books.push(data);
      
      // Log add book activity
      logActivity('book_add', `Added new book: "${data.title}" by ${data.author}`, data);
    }
    
    save(KEY_BOOKS, books);
    renderBooks();
    renderBorrowList();
    renderReservations();
    renderRecentReturns();
    updateDashboard();
    closeBookModal();
  });

  // Render books table
  function renderBooks(filter){
    const list = (filter && filter.length) ? filter : books;
    booksTableBody.innerHTML = '';
    
    if (list.length === 0) {
      booksTableBody.innerHTML = `
        <tr>
          <td colspan="8" style="text-align: center; padding: 40px; color: #666;">
            📚 No books added yet. Click "+ Add New" to add your first book.
          </td>
        </tr>
      `;
      return;
    }
    
    list.forEach(b => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${escapeHtml(b.title)}</td>
        <td>${escapeHtml(b.author)}</td>
        <td>${escapeHtml(b.publisher)}</td>
        <td>${escapeHtml(b.isbn)}</td>
        <td>${escapeHtml(b.category)}</td>
        <td>${b.copies}</td>
        <td><span class="status-badge ${statusClass(b.status)}">${capitalize(b.status)}</span></td>
        <td class="actions">
          <button class="small-btn edit" data-action="edit" data-isbn="${b.isbn}">Edit</button>
          <button class="small-btn delete" data-action="delete" data-isbn="${b.isbn}">Delete</button>
        </td>
      `;
      booksTableBody.appendChild(tr);
    });
  }

  // Actions - event delegation for edit/delete
  booksTableBody.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if(!btn) return;
    const action = btn.dataset.action;
    const isbn = btn.dataset.isbn;
    if(action === 'edit') openBookModal(isbn);
    if(action === 'delete'){
      // Disallow deleting a book if it currently has active borrows
      const borrowedCount = borrows.filter(b => b.isbn === isbn && b.status === 'Borrowed').length;
      if (borrowedCount > 0) {
        alert('Cannot delete this book because it has active borrowed copy/copies.');
        return;
      }

      if(confirm('Delete this book?')){
        const bookToDelete = books.find(b => b.isbn === isbn);
        if (bookToDelete) {
          // Check for active reservations
          const reservedCount = reserves.filter(r => r.isbn === isbn && r.status === 'Pending').length;
          if (reservedCount > 0) {
            if (!confirm(`This book has ${reservedCount} active reservation(s). Deleting it will cancel these reservations. Continue?`)) {
              return;
            }
            // Remove related reservations
            reserves = reserves.filter(r => r.isbn !== isbn);
            save(KEY_RESERVES, reserves);
          }
        }
        
        books = books.filter(b => b.isbn !== isbn);
        save(KEY_BOOKS, books);
        
        // Log deletion
        if (bookToDelete) {
          logActivity('book_delete', `Deleted book: "${bookToDelete.title}" by ${bookToDelete.author}`, bookToDelete);
        }
        
        renderBooks();
        renderReservations();
        updateDashboard();
      }
    }
  });

  // Search
  function doSearch(q){
    if(!q) return renderBooks();
    q = q.toLowerCase();
    const filtered = books.filter(b => [b.title,b.author,b.isbn,b.category].join(' ').toLowerCase().includes(q));
    renderBooks(filtered);
  }
  searchBookInput && searchBookInput.addEventListener('input', e => doSearch(e.target.value));
  searchTop && searchTop.addEventListener('input', e => {
    doSearch(e.target.value);
    // navigate to Books page when searching from top
    document.querySelectorAll('.nav-item').forEach(n=>n.classList.remove('active'));
    document.querySelector('.nav-item[data-page="books"]').classList.add('active');
    showPageAndActivate('books');
  });

  // Borrow/Return form handlers
  const borrowForm = document.getElementById('borrowForm');
  const returnForm = document.getElementById('returnForm');
  borrowForm && borrowForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const user = document.getElementById('borrowUserId').value.trim();
    const isbn = document.getElementById('borrowISBN').value.trim();
    const days = Number(document.getElementById('borrowDays').value) || 14;
    const book = books.find(b => b.isbn === isbn);
    // require both userid and isbn
    if(!user){ alert('User ID is required.'); return; }
    if(!isbn){ alert('ISBN is required.'); return; }

    // ensure user exists
    const userExists = users.find(u => u.userid === user);
    if(!userExists){
      // Prompt to register user and navigate to Users page / open modal
      if(confirm('User ID not found. Would you like to register this user now?')){
        // navigate to Users page and open the registration modal
        document.querySelectorAll('.nav-item').forEach(n=>n.classList.remove('active'));
        const usersNav = document.querySelector('.nav-item[data-page="users"]'); if(usersNav) usersNav.classList.add('active');
        showPageAndActivate('users');
        // open new user modal (pre-fill userid if possible)
        openUserForm();
        // prefill userid in the form after a short delay
        setTimeout(()=>{ if(userForm && userForm.userid) userForm.userid.value = user; }, 80);
      }
      return;
    }
    
    if(!book){ 
      alert('Book not found'); 
      return; 
    }
    
    // Prevent user from having more than one active borrowed book
    const activeForUser = borrows.filter(b => b.user === user && b.status === 'Borrowed');
    if(activeForUser.length > 0){
      alert('This user already has an active borrowed book. Please return it before borrowing another.');
      return;
    }

    // Prevent duplicate same-user same-isbn borrow
    if(borrows.find(b => b.user === user && b.isbn === isbn && b.status === 'Borrowed')){
      alert('This user already has this book borrowed.');
      return;
    }

    // check available copies
    const copies = Number(book.copies) || 0;
    if(copies <= 0){ 
      alert('No copies available for this book. Consider reserving it.'); 
      return; 
    }

    // decrease copies and update availability
    book.copies = copies - 1;
    book.status = book.copies > 0 ? 'available' : 'borrowed';
    const borrowedDate = new Date();
    const due = new Date(borrowedDate.getTime() + days * 24*60*60*1000);
    const dueIso = due.toISOString().slice(0,10);

    // Store book information in borrow record
    borrows.push({
      id: Date.now() + Math.random(),
      user,
      isbn,
      bookTitle: book.title,
      bookAuthor: book.author,
      borrowedDate: borrowedDate.toISOString(),
      dueDate: dueIso,
      status: 'Borrowed',
      days
    });
    
    save(KEY_BOOKS, books); 
    save(KEY_BORROWS, borrows);
    
    // Log borrow activity
    logActivity('borrow', `${user} borrowed "${book.title}" for ${days} days`, {
      user, 
      isbn, 
      bookTitle: book.title,
      days,
      dueDate: dueIso
    });
    
    renderBorrowList(); 
    renderBooks(); 
    updateDashboard(); 
    borrowForm.reset();
  });
  
  returnForm && returnForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const user = document.getElementById('returnUserId').value.trim();
    const isbnInput = document.getElementById('returnISBN').value.trim();

    if(!user){ alert('User ID is required to return a book.'); return; }
    if(!isbnInput){ alert('ISBN is required to return a book.'); return; }

    // ensure user exists
    const returnUserExists = users.find(u => u.userid === user);
    if(!returnUserExists){
      if(confirm('User ID not found. Would you like to register this user now?')){
        document.querySelectorAll('.nav-item').forEach(n=>n.classList.remove('active'));
        const usersNav = document.querySelector('.nav-item[data-page="users"]'); if(usersNav) usersNav.classList.add('active');
        showPageAndActivate('users');
        openUserForm();
        setTimeout(()=>{ if(userForm && userForm.userid) userForm.userid.value = user; }, 80);
      }
      return;
    }

    // find matching borrowed record for that user+isbn
    const idx = borrows.findIndex(b => b.isbn === isbnInput && b.user === user && b.status === 'Borrowed');
    if(idx === -1){
      alert('No borrowed record found for that User ID and ISBN.');
      return;
    }

    const rec = borrows[idx];
    const isbn = rec.isbn;
    const bookTitle = rec.bookTitle || 'Unknown Book';

    rec.status = 'Returned';
    rec.returnDate = new Date().toISOString();
    
    // on return increase copies and update book status
    const book = books.find(b => b.isbn===isbn);
    if(book){
      book.copies = (Number(book.copies) || 0) + 1;
      if(book.copies > 0) book.status = 'available';
    }
    
    save(KEY_BOOKS, books); 
    save(KEY_BORROWS, borrows);
    
    // Log return activity
    logActivity('return', `${user} returned "${bookTitle}"`, {
      user,
      isbn,
      bookTitle,
      borrowId: idx,
      borrowRecordId: rec.id
    });
    
    renderBorrowList(); 
    renderBooks(); 
    updateDashboard(); 
    returnForm.reset();
    
    // notify reservations if copies became available
    notifyReservations(isbn);
  });

  function renderBorrowList(){
    const tb = document.querySelector('#borrowTable tbody'); 
    if(!tb) return;
    
    tb.innerHTML = '';
    
    // Only show currently borrowed items in the Borrowed Books List
    const activeBorrows = borrows.filter(x => x.status === 'Borrowed');
    const list = borrowFilterUser ? activeBorrows.filter(x=>x.user===borrowFilterUser) : activeBorrows;
    
    if (list.length === 0) {
      tb.innerHTML = `
        <tr>
          <td colspan="8" style="text-align: center; padding: 20px; color: #666;">
            📖 No books currently borrowed
          </td>
        </tr>
      `;
      return;
    }
    
    list.forEach((b,i)=>{
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${escapeHtml(b.user)}</td>
        <td>${escapeHtml(b.isbn)}</td>
        <td>${escapeHtml(b.bookTitle || 'N/A')}</td>
        <td>${b.days? escapeHtml(String(b.days)) : '-'}</td>
        <td>${new Date(b.borrowedDate).toLocaleDateString()}</td>
        <td>${b.dueDate}</td>
        <td>${b.status}</td>
        <td>
          ${b.status==='Borrowed'?`
            <div style="display: flex; gap: 4px;">
              <button class="btn" data-action="renew" data-index="${i}">Renew</button>
              <button class="delete-activity" data-action="deleteBorrow" data-id="${b.id}" title="Delete borrow record">×</button>
            </div>
          `:'-'}
        </td>
      `;
      tb.appendChild(tr);
    });
    
    // show/hide filter bar
    const borrowFilterBar = document.getElementById('borrowFilterBar');
    const borrowFilterName = document.getElementById('borrowFilterName');
    const clearBorrowFilter = document.getElementById('clearBorrowFilter');
    
    if(borrowFilterUser){
      if(borrowFilterBar && borrowFilterName){ 
        borrowFilterName.innerText = borrowFilterUser; 
        borrowFilterBar.style.display = 'block'; 
      }
      if(clearBorrowFilter){ 
        clearBorrowFilter.style.display = 'inline-block'; 
      }
    } else {
      if(borrowFilterBar) borrowFilterBar.style.display = 'none';
      if(clearBorrowFilter) clearBorrowFilter.style.display = 'none';
    }
  }
  
  document.querySelector('#borrowTable tbody') && document.querySelector('#borrowTable tbody').addEventListener('click', (e)=>{
    const btn = e.target.closest('button'); 
    if(!btn) return;
    
    if(btn.dataset.action === 'renew'){
      const idx = Number(btn.dataset.index);
      const newDue = prompt('Enter new due date (YYYY-MM-DD):', borrows[idx].dueDate);
      if(newDue){ 
        const oldDue = borrows[idx].dueDate;
        borrows[idx].dueDate = newDue; 
        save(KEY_BORROWS, borrows); 
        renderBorrowList(); 
        updateDashboard();
        
        // Log renewal
        const borrow = borrows[idx];
        logActivity('renew', 
          `${borrow.user} renewed "${borrow.bookTitle}" (new due: ${newDue})`, 
          { 
            user: borrow.user, 
            isbn: borrow.isbn, 
            bookTitle: borrow.bookTitle,
            oldDueDate: oldDue,
            newDueDate: newDue 
          }
        );
      }
    }
  });

  // clear borrow filter
  const clearBorrowFilterBtn = document.getElementById('clearBorrowFilter');
  clearBorrowFilterBtn && clearBorrowFilterBtn.addEventListener('click', ()=>{
    borrowFilterUser = null; 
    renderBorrowList();
  });

  // Reservations
  const reserveForm = document.getElementById('reserveForm');
  reserveForm && reserveForm.addEventListener('submit', (e)=>{
    e.preventDefault();
    const user = document.getElementById('reserveUser').value.trim();
    const isbn = document.getElementById('reserveISBN').value.trim();
    const book = books.find(b=>b.isbn===isbn);
    
    if(!book){ 
      alert('Book not found'); 
      return; 
    }
    
    if(book.status === 'available'){ 
      alert('Book is available. Borrow instead.'); 
      return; 
    }
    
    if(reserves.find(r=>r.user===user && r.isbn===isbn)){ 
      alert('Already reserved'); 
      return; 
    }
    
    reserves.push({
      id: Date.now() + Math.random(),
      user,
      isbn,
      bookTitle: book.title,
      bookAuthor: book.author,
      reserveDate: new Date().toISOString(),
      status: 'Pending',
      notified: false
    });
    
    save(KEY_RESERVES,reserves); 
    renderReservations(); 
    reserveForm.reset();
    
    // Log reservation activity
    logActivity('reserve', `${user} reserved "${book.title}"`, {
      user,
      isbn,
      bookTitle: book.title
    });
    
    // update dashboard/analytics after a new reservation
    updateDashboard();
  });

  function renderReservations(){
    const tb = document.querySelector('#reserveTable tbody'); 
    if(!tb) return; 
    
    tb.innerHTML='';
    
    if (reserves.length === 0) {
      tb.innerHTML = `
        <tr>
          <td colspan="7" style="text-align: center; padding: 20px; color: #666;">
            📋 No active reservations
          </td>
        </tr>
      `;
      return;
    }
    
    reserves.forEach((r,i)=>{
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${escapeHtml(r.user)}</td>
        <td>${escapeHtml(r.isbn)}</td>
        <td>${escapeHtml(r.bookTitle || 'N/A')}</td>
        <td>${new Date(r.reserveDate).toLocaleDateString()}</td>
        <td><span class="status-badge ${r.status==='Pending'?'status-reserved':'status-available'}">${r.status}</span></td>
        <td>${r.notified? 'Sent':'-'}</td>
        <td>
          <div style="display: flex; gap: 4px;">
            <button class="small-btn delete" data-action="cancel" data-index="${i}">Cancel</button>
            <button class="delete-activity" data-action="deleteReservation" data-id="${r.id}" title="Delete reservation">×</button>
          </div>
        </td>
      `;
      tb.appendChild(tr);
    });
  }
  
  document.querySelector('#reserveTable tbody') && document.querySelector('#reserveTable tbody').addEventListener('click', (e)=>{
    const btn = e.target.closest('button'); 
    if(!btn) return;
    
    if(btn.dataset.action==='cancel'){
      const i = Number(btn.dataset.index);
      if(confirm('Cancel reservation?')){ 
        const reservation = reserves[i];
        reserves.splice(i,1); 
        save(KEY_RESERVES,reserves); 
        renderReservations(); 
        
        // Log cancellation
        if (reservation) {
          logActivity('reserve_cancel', 
            `${reservation.user} canceled reservation for "${reservation.bookTitle}"`, 
            {
              user: reservation.user,
              isbn: reservation.isbn,
              bookTitle: reservation.bookTitle
            }
          );
        }
        
        updateDashboard();
      }
    }
  });

  // --- Users management ---
  function openUserForm(editUserid){
    if(!userModal) return;
    userModal.classList.add('open');
    userForm.dataset.edit = editUserid || '';
    document.getElementById('userFormTitle').innerText = editUserid ? 'Edit User' : 'Register User';
    if(editUserid){
      const u = users.find(x=>x.userid===editUserid);
      if(u){
        userForm.userid.value = u.userid;
        userForm.userid.disabled = true; // don't allow changing userid while editing
        userForm.firstname.value = u.firstname || '';
        userForm.lastname.value = u.lastname || '';
        userForm.role.value = u.role || 'student';
        userForm.email.value = u.email || '';
        userForm.phonenumber.value = u.phonenumber || '';
      }
    } else {
      userForm.reset();
      userForm.userid.disabled = false;
    }
    // focus first input
    setTimeout(()=> userForm.userid && userForm.userid.focus(), 50);
  }

  function closeUserForm(){ if(!userModal) return; userModal.classList.remove('open'); userForm.reset(); userForm.dataset.edit = ''; userForm.userid.disabled = false; }

  function renderUsers(){
    if(!usersTableBody) return;
    usersTableBody.innerHTML = '';
    if(users.length === 0){
      usersTableBody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:20px;color:#666">No users registered yet.</td></tr>';
      return;
    }
    users.forEach(u=>{
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${escapeHtml(u.userid)}</td>
        <td>${escapeHtml(u.firstname)}</td>
        <td>${escapeHtml(u.lastname)}</td>
        <td>${escapeHtml(u.role)}</td>
        <td>${escapeHtml(u.email||'')}</td>
        <td>${escapeHtml(u.phonenumber||'')}</td>
        <td class="actions">
          <button class="small-btn edit" data-action="editUser" data-userid="${escapeHtml(u.userid)}">Edit</button>
          <button class="small-btn delete" data-action="deleteUser" data-userid="${escapeHtml(u.userid)}">Delete</button>
        </td>
      `;
      usersTableBody.appendChild(tr);
    });
  }

  // Button handlers
  showUserFormBtn && showUserFormBtn.addEventListener('click', ()=> openUserForm());
  cancelUserForm && cancelUserForm.addEventListener('click', ()=> closeUserForm());

  // close user modal when clicking the modal close button (generic .close already handled) or outside is handled by existing window click

  userForm && userForm.addEventListener('submit', (e)=>{
    e.preventDefault();
    const editId = userForm.dataset.edit || '';
    const userid = userForm.userid.value.trim();
    const firstname = userForm.firstname.value.trim();
    const lastname = userForm.lastname.value.trim();
    const role = userForm.role.value;
    const email = userForm.email.value.trim();
    const phonenumber = userForm.phonenumber.value.trim();

    if(!userid){ alert('User ID is required and must be unique.'); return; }

    // When creating, ensure unique userid
    if(!editId){
      if(users.find(x=>x.userid===userid)){ alert('User ID already exists. Choose a unique User ID.'); return; }
      const u = { userid, firstname, lastname, role, email, phonenumber };
      users.push(u);
      save(KEY_USERS, users);
      logActivity('user_add', `Added user ${userid} (${firstname} ${lastname})`, { userid, firstname });
      alert('User registered.');
    } else {
      // edit existing - find and update
      const idx = users.findIndex(x=>x.userid===editId);
      if(idx === -1){ alert('User not found.'); closeUserForm(); return; }
      users[idx].firstname = firstname;
      users[idx].lastname = lastname;
      users[idx].role = role;
      users[idx].email = email;
      users[idx].phonenumber = phonenumber;
      save(KEY_USERS, users);
      logActivity('user_update', `Updated user ${editId}`, { userid: editId });
      alert('User updated.');
    }

    renderUsers();
    closeUserForm();
  });

  // Table actions (edit/delete)
  usersTableBody && usersTableBody.addEventListener('click', (e)=>{
    const btn = e.target.closest('button'); if(!btn) return;
    const action = btn.dataset.action;
    const userid = btn.dataset.userid;
    if(action === 'editUser'){
      openUserForm(userid);
    } else if(action === 'deleteUser'){
      // Prevent deleting a user who currently has active borrowed books
      const activeBorrowsForUser = borrows.filter(b => b.user === userid && b.status === 'Borrowed');
      if(activeBorrowsForUser.length > 0){
        alert('Please do not delete this user because they have active borrowed book(s).');
        return;
      }

      if(!confirm('Delete user ' + userid + '?')) return;
      users = users.filter(u=>u.userid!==userid);
      save(KEY_USERS, users);
      logActivity('user_delete', `Deleted user ${userid}`, { userid });
      renderUsers();
    }
  });

  // Notifications when book becomes available
  function notifyReservations(isbn){
    let changed = false;
    reserves.forEach(r=>{ 
      if(r.isbn===isbn && !r.notified){ 
        r.status='Available'; 
        r.notified=true; 
        alert(`Notification sent to ${r.user} for ISBN ${isbn}`); 
        changed = true; 
      }
    });
    
    if(changed) { 
      save(KEY_RESERVES,reserves); 
      renderReservations(); 
      
      // Log notifications
      reserves.filter(r=>r.isbn===isbn && r.notified).forEach(r=> 
        logActivity('notify', `Notified ${r.user} about "${r.bookTitle}" availability`, {
          user: r.user, 
          isbn, 
          bookTitle: r.bookTitle
        })
      );
    }
    
    if(changed){
      updateDashboard();
    }
  }

  // Analytics (word-based) - populate analytics section with textual insights
  function renderAnalytics(){
    const summaryEl = document.getElementById('analyticsSummary');
    const trendsList = document.getElementById('borrowTrendsList');
    const mostBorrowedEl = document.getElementById('mostBorrowedBook');
    const mostActiveEl = document.getElementById('mostActiveUser');
    const totalBorrowedEl = document.getElementById('totalBorrowedReports');
    const inventoryEl = document.getElementById('inventoryCount');
    const totalReturnsEl = document.getElementById('totalReturns');

    // compute borrow counts per book and per user
    const borrowCounts = {};
    const userCounts = {};
    borrows.forEach(b => {
      borrowCounts[b.isbn] = (borrowCounts[b.isbn] || 0) + 1;
      userCounts[b.user] = (userCounts[b.user] || 0) + 1;
    });

    // most borrowed book
    let topIsbn = null; 
    let topCount = 0;
    
    for(const isbn in borrowCounts){ 
      if(borrowCounts[isbn] > topCount){ 
        topCount = borrowCounts[isbn]; 
        topIsbn = isbn; 
      }
    }
    
    const topBook = books.find(b=>b.isbn===topIsbn);
    if(mostBorrowedEl){
      mostBorrowedEl.innerText = topBook ? `${topBook.title} — ${topCount} borrows` : 'N/A';
      mostBorrowedEl.dataset.isbn = topIsbn || '';
    }

    // most active user
    let topUser = null; 
    let topUserCount = 0;
    
    for(const u in userCounts){ 
      if(userCounts[u] > topUserCount){ 
        topUserCount = userCounts[u]; 
        topUser = u; 
      }
    }
    
    if(mostActiveEl){
      mostActiveEl.innerText = topUser ? `${topUser} — ${topUserCount} borrows` : 'N/A';
      mostActiveEl.dataset.user = topUser || '';
    }

    // totals (borrowed-focused)
    const currentBorrowedCount = borrows.filter(b=>b.status==='Borrowed').length;
    totalBorrowedEl && (totalBorrowedEl.innerText = currentBorrowedCount);
    
    // returns (from activity log)
    const totalReturnsCount = activityLog.filter(a=>a.type==='return').length;
    totalReturnsEl && (totalReturnsEl.innerText = totalReturnsCount);
    
    // Inventory: follow 'Total Books' (number of distinct book records)
    const inventoryCount = books.length;
    inventoryEl && (inventoryEl.innerText = inventoryCount);

    // summary - focus on borrowed information
    if(summaryEl){
      if (books.length === 0) {
        summaryEl.innerText = 'No books in inventory yet. Add books to see analytics.';
      } else {
        summaryEl.innerText = `Most borrowed: ${topBook? topBook.title:'N/A'} (${topCount} borrows). Most active user: ${topUser? topUser:'N/A'} (${topUserCount} borrows). Currently borrowed: ${currentBorrowedCount}. Inventory (Total Books): ${inventoryCount}.`;
      }
    }

    // trends list - show books with borrows (sorted) and make items clickable
    if(trendsList){
      trendsList.innerHTML = '';
      const entries = Object.keys(borrowCounts).map(isbn => ({isbn, count: borrowCounts[isbn]}));
      
      if(entries.length === 0){
        trendsList.innerHTML = '<li>No borrowing activity yet.</li>';
      } else {
        entries.sort((a,b)=>b.count-a.count);
        entries.forEach(en => {
          const book = books.find(x=>x.isbn===en.isbn);
          const label = book? book.title : en.isbn;
          const li = document.createElement('li');
          li.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <span>${escapeHtml(label)} — ${en.count} borrows</span>
              <button class="delete-activity" data-action="deleteTrend" data-isbn="${en.isbn}" title="Delete trend">×</button>
            </div>
          `;
          li.dataset.isbn = en.isbn;
          li.classList.add('clickable');
          trendsList.appendChild(li);
        });
      }
    }
    
    // Update overdue report
    updateOverdueReport();
  }

  // Update overdue report
  function updateOverdueReport() {
    const overdueList = document.getElementById('overdueList');
    if (!overdueList) return;
    
    const today = new Date();
    const overdueItems = borrows.filter(b => {
      if (b.status !== 'Borrowed') return false;
      const dueDate = new Date(b.dueDate);
      return dueDate < today;
    });
    
    overdueList.innerHTML = '';
    
    if (overdueItems.length === 0) {
      overdueList.innerHTML = '<li class="empty-activity">No overdue books right now.</li>';
      return;
    }
    
    overdueItems.sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));
    
    overdueItems.forEach((item, index) => {
      const li = document.createElement('li');
      li.classList.add('overdue-item');
      li.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <div>
            <strong>${escapeHtml(item.user)}</strong> — ${escapeHtml(item.bookTitle || 'Unknown Book')}
            <div style="font-size: 12px; color: #666;">
              Due: <span class="overdue-date">${item.dueDate}</span> | Borrowed: ${new Date(item.borrowedDate).toLocaleDateString()}
            </div>
          </div>
          <div style="display: flex; gap: 8px; align-items: center;">
            <button class="small-btn" data-action="viewBook" data-isbn="${escapeHtml(item.isbn)}" title="View Book">View</button>
            <button class="delete-activity" data-action="deleteOverdue" data-id="${item.id}" title="Delete overdue record">×</button>
          </div>
        </div>
      `;
      overdueList.appendChild(li);
    });
  }

  // render recent returns list from activityLog - ONLY RETURNS for Reports section
  function renderRecentReturns(){
    const recentReturnsList = document.getElementById('recentReturnsList');
    if(!recentReturnsList) return;
    recentReturnsList.innerHTML = '';
    
    // Filter only return activities for Reports section
    const returnActivities = activityLog.filter(a => a.type === 'return');
    
    if(returnActivities.length === 0){
      recentReturnsList.innerHTML = '<li class="return-item">No return activities yet.</li>';
      return;
    }
    
    // Show only last 12 returns
    const maxItems = 12;
    const start = Math.max(0, returnActivities.length - maxItems);
    
    for(let i = returnActivities.length - 1; i >= start; i--){
      const r = returnActivities[i];
      const li = document.createElement('li');
      li.classList.add('return-item');
      li.dataset.activityId = r.id || r.ts;
      
      const ts = new Date(r.ts).toLocaleString();
      const meta = r.meta || {};
      
      // Build content with action buttons
      let html = `<div style="display:flex;gap:8px;align-items:center;justify-content:space-between">`;
      html += `<div style="flex:1">
        <strong>📚 Return</strong> — ${escapeHtml(r.message)} 
        <div style="font-size:11px;color:#666">${escapeHtml(ts)}</div>
      </div>`;
      
      // Actions
      html += `<div class="return-actions">`;
      if(meta.isbn){ 
        html += `<button class="small-btn" data-action="viewBook" data-isbn="${escapeHtml(meta.isbn)}">View Book</button>`;
        html += `<button class="small-btn" data-action="undoReturn" data-user="${escapeHtml(meta.user||'')}" data-isbn="${escapeHtml(meta.isbn||'')}">Undo</button>`;
      }
      html += `<button class="delete-activity" data-action="deleteReturnActivity" data-id="${r.id || r.ts}" data-borrow-id="${meta.borrowRecordId || ''}" title="Delete this return activity">×</button>`;
      html += `</div></div>`;
      
      li.innerHTML = html;
      recentReturnsList.appendChild(li);
    }
  }

  // Update dashboard recent activity - SHOWS ALL ACTIVITIES
  function updateDashboardRecentActivity() {
    const recent = document.getElementById('recentActivity'); 
    if(!recent) return;
    
    recent.innerHTML = '';
    
    // Get all activities (not just returns)
    const activities = activityLog.slice(-8).reverse(); // Last 8 activities
    
    if(activities.length === 0) {
      recent.innerHTML = '<li class="empty-activity">No recent activity yet. Add books, borrow books, or make reservations to see activities here.</li>';
    } else {
      activities.forEach(a => {
        const li = document.createElement('li');
        const ts = new Date(a.ts).toLocaleString();
        
        // Different icons for different activity types
        let icon = '📝';
        if (a.type === 'borrow') icon = '📖';
        if (a.type === 'return') icon = '📚';
        if (a.type === 'reserve') icon = '📋';
        if (a.type === 'book_add') icon = '➕';
        if (a.type === 'book_update') icon = '✏️';
        if (a.type === 'book_delete') icon = '🗑️';
        if (a.type === 'renew') icon = '🔄';
        if (a.type === 'notify') icon = '🔔';
        if (a.type === 'reserve_cancel') icon = '❌';
        if (a.type === 'auth') icon = '🔐';
        if (a.type === 'system') icon = '⚙️';
        if (a.type === 'password_change') icon = '🔑';
        
        li.innerHTML = `
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <div style="display: flex; align-items: flex-start; gap: 8px;">
              <div style="font-size: 18px;">${icon}</div>
              <div>
                <div>${escapeHtml(a.message)}</div>
                <div style="font-size: 11px; color: #666;">${escapeHtml(ts)}</div>
              </div>
            </div>
            <button class="delete-activity" data-action="deleteDashboardActivity" data-id="${a.id || a.ts}" data-type="${a.type}" data-meta='${JSON.stringify(a.meta || {})}' title="Delete this activity">×</button>
          </div>
        `;
        li.dataset.type = a.type;
        recent.appendChild(li);
      });
    }
  }

  // Handle all delete actions
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    
    const action = btn.dataset.action;
    
    // Delete activity from dashboard
    if (action === 'deleteDashboardActivity') {
      const activityId = btn.dataset.id;
      const activityType = btn.dataset.type;
      const meta = JSON.parse(btn.dataset.meta || '{}');
      
      if (!confirm('Delete this activity record?')) return;
      
      // Find and remove the activity (compare as strings to handle dataset string ids)
      const initialLength = activityLog.length;
      activityLog = activityLog.filter(a => String(a.id || a.ts) !== String(activityId));
      
      if (activityLog.length < initialLength) {
        save(KEY_ACTIVITY, activityLog);
        updateDashboardRecentActivity();
        renderRecentReturns();
        renderAnalytics();
        alert('Activity deleted successfully.');
      }
      return;
    }
    
    // Delete return activity from reports section
    if (action === 'deleteReturnActivity') {
      const activityId = btn.dataset.id;
      const borrowId = btn.dataset.borrowId;
      
      if (!confirm('Delete this return activity? This will remove it from reports.')) return;
      
      // Find and remove the activity (compare as strings)
      const initialLength = activityLog.length;
      activityLog = activityLog.filter(a => String(a.id || a.ts) !== String(activityId));
      
      if (activityLog.length < initialLength) {
        save(KEY_ACTIVITY, activityLog);
        renderRecentReturns();
        updateDashboardRecentActivity();
        alert('Return activity deleted successfully.');
      }
      return;
    }
    
    // Delete borrow record
    if (action === 'deleteBorrow') {
      const borrowId = btn.dataset.id;
      
      if (!confirm('Delete this borrow record? This will permanently remove it from the system.')) return;
      
      // Find and remove the borrow record (IDs stored as numbers, dataset gives strings)
      const borrowIndex = borrows.findIndex(b => String(b.id) === String(borrowId));
      if (borrowIndex !== -1) {
        const borrow = borrows[borrowIndex];
        
        // If book is currently borrowed, increase available copies
        if (borrow.status === 'Borrowed') {
          const book = books.find(b => b.isbn === borrow.isbn);
          if (book) {
            book.copies = (Number(book.copies) || 0) + 1;
            if (book.copies > 0) book.status = 'available';
            save(KEY_BOOKS, books);
          }
        }
        
        borrows.splice(borrowIndex, 1);
        save(KEY_BORROWS, borrows);
        
        // Log deletion
        logActivity('borrow_delete', `Deleted borrow record: ${borrow.user} borrowed "${borrow.bookTitle}"`, {
          user: borrow.user,
          isbn: borrow.isbn,
          bookTitle: borrow.bookTitle
        });
        
        renderBorrowList();
        renderBooks();
        updateDashboard();
        alert('Borrow record deleted successfully.');
      }
      return;
    }
    
    // Delete reservation record
    if (action === 'deleteReservation') {
      const reservationId = btn.dataset.id;
      
      if (!confirm('Delete this reservation record? This will permanently remove it from the system.')) return;
      
      // Find and remove the reservation record (compare as strings)
      const reservationIndex = reserves.findIndex(r => String(r.id) === String(reservationId));
      if (reservationIndex !== -1) {
        const reservation = reserves[reservationIndex];
        reserves.splice(reservationIndex, 1);
        save(KEY_RESERVES, reserves);
        
        // Log deletion
        logActivity('reserve_delete', `Deleted reservation: ${reservation.user} reserved "${reservation.bookTitle}"`, {
          user: reservation.user,
          isbn: reservation.isbn,
          bookTitle: reservation.bookTitle
        });
        
        renderReservations();
        updateDashboard();
        alert('Reservation record deleted successfully.');
      }
      return;
    }
    
    // Delete overdue record
    if (action === 'deleteOverdue') {
      const borrowId = btn.dataset.id;
      
      if (!confirm('Delete this overdue record? This will mark the book as available and remove the borrow record.')) return;
      
      // Find and remove the borrow record (compare as strings)
      const borrowIndex = borrows.findIndex(b => String(b.id) === String(borrowId));
      if (borrowIndex !== -1) {
        const borrow = borrows[borrowIndex];
        
        // Increase available copies since we're deleting the overdue record
        const book = books.find(b => b.isbn === borrow.isbn);
        if (book) {
          book.copies = (Number(book.copies) || 0) + 1;
          if (book.copies > 0) book.status = 'available';
          save(KEY_BOOKS, books);
        }
        
        borrows.splice(borrowIndex, 1);
        save(KEY_BORROWS, borrows);
        
        // Log deletion
        logActivity('overdue_delete', `Deleted overdue record: ${borrow.user} - "${borrow.bookTitle}"`, {
          user: borrow.user,
          isbn: borrow.isbn,
          bookTitle: borrow.bookTitle
        });
        
        renderBorrowList();
        renderBooks();
        updateDashboard();
        updateOverdueReport();
        alert('Overdue record deleted successfully. Book is now available.');
      }
      return;
    }
    
    // Delete trend item
    if (action === 'deleteTrend') {
      const isbn = btn.dataset.isbn;
      if (!confirm('Remove this book from trends? This will not delete the book itself.')) return;
      
      // Remove borrow records for this ISBN to remove from trends
      const initialCount = borrows.length;
      borrows = borrows.filter(b => b.isbn !== isbn);
      
      if (borrows.length < initialCount) {
        save(KEY_BORROWS, borrows);
        renderAnalytics();
        renderBorrowList();
        updateDashboard();
        alert('Book removed from borrowing trends.');
      }
      return;
    }
  });

  // delegate click on recent returns list for action buttons (in Reports section)
  const recentReturnsEl = document.getElementById('recentReturnsList');
  recentReturnsEl && recentReturnsEl.addEventListener('click', (e)=>{
    const btn = e.target.closest('button');
    if(!btn) return;
    const action = btn.dataset.action;
    
    if(action === 'viewBook'){
      const isbn = btn.dataset.isbn;
      if(!isbn) return;
      document.querySelectorAll('.nav-item').forEach(n=>n.classList.remove('active'));
      const booksNav = document.querySelector('.nav-item[data-page="books"]'); 
      if(booksNav) booksNav.classList.add('active');
      showPageAndActivate('books');
      document.getElementById('searchTop').value = isbn; 
      searchTop.dispatchEvent(new Event('input'));
      return;
    }
    
    if(action === 'undoReturn'){
      const user = btn.dataset.user || '';
      const isbn = btn.dataset.isbn || '';
      if(!confirm(`Undo return for ${user} / ${isbn}? This will mark the borrow as Borrowed again.`)) return;
      
      // Find most recent returned borrow record for this user/isbn
      const candidates = borrows.map((b,i)=>({b,i})).filter(x=>
        x.b.user===user && x.b.isbn===isbn && x.b.status==='Returned'
      );
      
      if(candidates.length === 0){ 
        alert('No returned borrow record found to undo.'); 
        return; 
      }
      
      candidates.sort((a,b)=> new Date(b.b.borrowedDate) - new Date(a.b.borrowedDate));
      const idx = candidates[0].i;
      borrows[idx].status = 'Borrowed';
      delete borrows[idx].returnDate; // Remove return date
      
      // Decrement copies back (ensure not negative)
      const book = books.find(b=>b.isbn===isbn);
      if(book){
        if(Number(book.copies) > 0) book.copies = Number(book.copies) - 1;
        else book.copies = 0;
        book.status = book.copies > 0 ? 'available' : 'borrowed';
      }
      
      save(KEY_BOOKS, books); 
      save(KEY_BORROWS, borrows);
      
      // Log undo activity
      const borrow = borrows[idx];
      logActivity('undo_return', 
        `Undid return for ${user} / "${borrow.bookTitle}"`, 
        {
          user, 
          isbn, 
          bookTitle: borrow.bookTitle,
          borrowId: idx
        }
      );
      
      renderBooks(); 
      renderBorrowList(); 
      renderReservations(); 
      renderRecentReturns(); 
      updateDashboard();
      return;
    }
  });

  // Interactivity: clicking most-borrowed or trend item shows book in Books (search)
  document.getElementById('mostBorrowedBook') && document.getElementById('mostBorrowedBook').addEventListener('click', (e)=>{
    const isbn = e.currentTarget.dataset.isbn;
    if(!isbn) return;
    // move to Books and search
    document.querySelectorAll('.nav-item').forEach(n=>n.classList.remove('active'));
    const booksNav = document.querySelector('.nav-item[data-page="books"]'); if(booksNav) booksNav.classList.add('active');
    showPageAndActivate('books');
    document.getElementById('searchTop').value = isbn; searchTop.dispatchEvent(new Event('input'));
  });

  document.getElementById('mostActiveUser') && document.getElementById('mostActiveUser').addEventListener('click', (e)=>{
    const user = e.currentTarget.dataset.user; if(!user) return;
    // filter borrow list for this user and show borrow page
    borrowFilterUser = user; renderBorrowList();
    document.querySelectorAll('.nav-item').forEach(n=>n.classList.remove('active'));
    const borrowNav = document.querySelector('.nav-item[data-page="borrow"]'); if(borrowNav) borrowNav.classList.add('active');
    showPageAndActivate('borrow');
  });

  // Inventory Count clickable -> go to Dashboard and highlight Total Books card
  const inventoryElClickable = document.getElementById('inventoryCount');
  inventoryElClickable && inventoryElClickable.classList.add('clickable');
  inventoryElClickable && inventoryElClickable.addEventListener('click', ()=>{
    // navigate to dashboard
    document.querySelectorAll('.nav-item').forEach(n=>n.classList.remove('active'));
    const dashNav = document.querySelector('.nav-item[data-page="dashboard"]'); if(dashNav) dashNav.classList.add('active');
    showPageAndActivate('dashboard');
    // highlight the first dash-card (Total Books)
    const firstCard = document.querySelector('.dashboard-grid .dash-card');
    if(firstCard){
      firstCard.classList.add('flash-highlight');
      setTimeout(()=> firstCard.classList.remove('flash-highlight'), 1200);
    }
  });

  // delegate clicks on borrowTrendsList
  document.getElementById('borrowTrendsList') && document.getElementById('borrowTrendsList').addEventListener('click', (e)=>{
    const li = e.target.closest('li'); if(!li || !li.dataset.isbn) return;
    const isbn = li.dataset.isbn;
    document.querySelectorAll('.nav-item').forEach(n=>n.classList.remove('active'));
    const booksNav = document.querySelector('.nav-item[data-page="books"]'); if(booksNav) booksNav.classList.add('active');
    showPageAndActivate('books');
    document.getElementById('searchTop').value = isbn; searchTop.dispatchEvent(new Event('input'));
  });

  // Dashboard counts
  function updateDashboard(){
    // basic counts
    document.getElementById('totalBooks').innerText = books.length;
    document.getElementById('totalBorrowed').innerText = (borrows || []).filter(b => String(b.status).toLowerCase() === 'borrowed').length;

    // Reserved count: count all reservation records (treat any record with an id as a reservation)
    const reservedCount = (reserves || []).filter(r => r && (r.id || r.user || r.isbn)).length;
    document.getElementById('totalReserved').innerText = reservedCount;

    // Overdue count: robust parsing of dueDate and ensure only currently borrowed items count
    const overdueCount = (borrows || []).filter(b => {
      if (!b) return false;
      if (String(b.status).toLowerCase() !== 'borrowed') return false;
      let due = new Date(b.dueDate);
      if (isNaN(due.getTime()) && typeof b.dueDate === 'string' && b.dueDate.length === 10) {
        // try parsing as local end-of-day
        due = new Date(b.dueDate + 'T23:59:59');
      }
      if (isNaN(due.getTime())) return false;
      return due < new Date();
    }).length;
    document.getElementById('totalOverdue').innerText = overdueCount;

    // Update recent activity (shows ALL activities)
    updateDashboardRecentActivity();

    // update analytics textual view as well
    renderAnalytics();
    // update recent returns/activity list (Reports section - only returns)
    renderRecentReturns();

    // Update overdue report
    updateOverdueReport();
  }

  // Utilities
  function load(key){ 
    try{ 
      const data = localStorage.getItem(key);
      return data ? JSON.parse(data) : null;
    } catch(e){
      return null;
    } 
  }
  
  function save(key,val){ 
    try {
      localStorage.setItem(key,JSON.stringify(val));
    } catch(e) {
      console.error('Error saving to localStorage:', e);
    }
  }
  
  function escapeHtml(s){ 
    if(!s) return ''; 
    return String(s)
      .replace(/&/g,'&amp;')
      .replace(/</g,'&lt;')
      .replace(/>/g,'&gt;')
      .replace(/"/g,'&quot;')
      .replace(/'/g,'&#039;');
  }
  
  function statusClass(s){ 
    return s==='available'?'status-available':s==='borrowed'?'status-borrowed':s==='overdue'?'status-borrowed':'status-reserved'; 
  }
  
  function capitalize(s){ 
    if(!s) return ''; 
    return s.charAt(0).toUpperCase()+s.slice(1); 
  }

  // Initial render
  renderBooks(); 
  renderBorrowList(); 
  renderReservations(); 
  renderUsers();
  updateDashboard();
  
  // Make dashboard cards clickable: go to Reservations and Reports/Overdue respectively
  try{
    const cardReserved = document.getElementById('cardReserved');
    const cardOverdue = document.getElementById('cardOverdue');
    if(cardReserved){ cardReserved.style.cursor = 'pointer'; cardReserved.addEventListener('click', ()=>{ document.querySelectorAll('.nav-item').forEach(n=>n.classList.remove('active')); const nav = document.querySelector('.nav-item[data-page="reservations"]'); if(nav) nav.classList.add('active'); showPageAndActivate('reservations'); }); }
    if(cardOverdue){ cardOverdue.style.cursor = 'pointer'; cardOverdue.addEventListener('click', ()=>{ document.querySelectorAll('.nav-item').forEach(n=>n.classList.remove('active')); const nav = document.querySelector('.nav-item[data-page="analytics"]'); if(nav) nav.classList.add('active'); showPageAndActivate('analytics'); // highlight overdue list briefly
      const ol = document.getElementById('overdueList'); if(ol){ ol.classList.add('flash-highlight'); setTimeout(()=>ol.classList.remove('flash-highlight'),1200); }
    }); }
  }catch(e){/* ignore */}
  // If URL has a hash for a page, show it (deep-link support)
  try{
    const h = (location.hash||'').replace('#','');
    if(h) showPageAndActivate(h);
    window.addEventListener('hashchange', ()=>{
      const nh = (location.hash||'').replace('#',''); if(nh) showPageAndActivate(nh);
    });
  }catch(e){ console.warn('Hash navigation not available', e); }
});
