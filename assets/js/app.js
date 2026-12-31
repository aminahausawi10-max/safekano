(() => {
  const STORAGE_KEY = 'mmrg_current_member';
  const API_URL = 'api.php';

  let currentMember = null;
  let currentPhotoDataUrl = '';
  let isEditingExisting = false;
  let cameraStream = null;

  // DOM Elements
  const mobileMenuBtn = document.getElementById('mobileMenuBtn');
  const mobileMenu = document.getElementById('mobileMenu');
  const registrationForm = document.getElementById('registrationForm');
  const submitRegistrationBtn = document.getElementById('submitRegistrationBtn');

  const fullNameInput = document.getElementById('fullName');
  const dobInput = document.getElementById('dob');
  const phoneInput = document.getElementById('phone');
  const addressInput = document.getElementById('address');
  const occupationInput = document.getElementById('occupation');

  const photoPlaceholder = document.getElementById('photoPlaceholder');
  const photoPreview = document.getElementById('photoPreview');
  const photoStatus = document.getElementById('photoStatus');
  const openCameraBtn = document.getElementById('openCameraBtn');
  const openGalleryBtn = document.getElementById('openGalleryBtn');
  const cameraFileInput = document.getElementById('cameraFileInput');
  const galleryFileInput = document.getElementById('galleryFileInput');

  const cameraModal = document.getElementById('cameraModal');
  const cameraVideo = document.getElementById('cameraVideo');
  const capturePhotoBtn = document.getElementById('capturePhotoBtn');
  const closeCameraBtn = document.getElementById('closeCameraBtn');
  const cancelCameraBtn = document.getElementById('cancelCameraBtn');

  const idCardEmptyState = document.getElementById('idCardEmptyState');
  const idCardGeneratedState = document.getElementById('idCardGeneratedState');
  const cardPhoto = document.getElementById('cardPhoto');
  const cardFullName = document.getElementById('cardFullName');
  const cardMembershipId = document.getElementById('cardMembershipId');
  const cardOccupation = document.getElementById('cardOccupation');
  const cardPhone = document.getElementById('cardPhone');
  const cardAddress = document.getElementById('cardAddress');
  const cardDob = document.getElementById('cardDob');
  const cardDateIssued = document.getElementById('cardDateIssued');

  const downloadIdBtn = document.getElementById('downloadIdBtn');
  const printIdBtn = document.getElementById('printIdBtn');
  const editDetailsBtn = document.getElementById('editDetailsBtn');
  const newMemberBtn = document.getElementById('newMemberBtn');

  const messageLockedState = document.getElementById('messageLockedState');
  const messageForm = document.getElementById('messageForm');
  const msgSenderName = document.getElementById('msgSenderName');
  const msgSenderId = document.getElementById('msgSenderId');
  const messageCategory = document.getElementById('messageCategory');
  const messageBody = document.getElementById('messageBody');
  const messagesList = document.getElementById('messagesList');
  const msgCountBadge = document.getElementById('msgCountBadge');
  const toastContainer = document.getElementById('toastContainer');

  // PWA & Auth Gate Elements
  const pwaInstallGate = document.getElementById('pwaInstallGate');
  const pwaInstallBtn = document.getElementById('pwaInstallBtn');
  const pwaIosInstructions = document.getElementById('pwaIosInstructions');
  const pwaManualInstructions = document.getElementById('pwaManualInstructions');
  const authGate = document.getElementById('authGate');
  const authTabSignIn = document.getElementById('authTabSignIn');
  const authTabRegister = document.getElementById('authTabRegister');
  const signInForm = document.getElementById('signInForm');
  const signInMembershipId = document.getElementById('signInMembershipId');
  const signInPhone = document.getElementById('signInPhone');
  const signInSubmitBtn = document.getElementById('signInSubmitBtn');
  const authRegisterPrompt = document.getElementById('authRegisterPrompt');
  const goToRegisterBtn = document.getElementById('goToRegisterBtn');

  let deferredInstallPrompt = null;

  function isAppInstalled() {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true ||
      localStorage.getItem('mmrg_pwa_installed') === '1'
    );
  }

  function isIosDevice() {
    return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
  }

  function updateGateState() {
    if (!isAppInstalled()) {
      pwaInstallGate.classList.remove('hidden');
      authGate.classList.add('hidden');
      return;
    }

    pwaInstallGate.classList.add('hidden');
    if (!currentMember) {
      authGate.classList.remove('hidden');
    } else {
      authGate.classList.add('hidden');
    }
  }

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    localStorage.setItem('mmrg_pwa_installed', '1');
    pwaInstallGate.classList.add('hidden');
    authGate.classList.add('hidden');
    showToast('App installed! Complete your registration below.');
    document.getElementById('register').scrollIntoView({ behavior: 'smooth' });
  });

  pwaInstallBtn.addEventListener('click', async () => {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const { outcome } = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      if (outcome === 'accepted') {
        localStorage.setItem('mmrg_pwa_installed', '1');
        pwaInstallGate.classList.add('hidden');
        authGate.classList.add('hidden');
        document.getElementById('register').scrollIntoView({ behavior: 'smooth' });
      }
      return;
    }

    if (isIosDevice()) {
      pwaIosInstructions.classList.remove('hidden');
    } else {
      pwaManualInstructions.classList.remove('hidden');
    }
  });

  document.querySelectorAll('.pwa-continue-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      localStorage.setItem('mmrg_pwa_installed', '1');
      pwaInstallGate.classList.add('hidden');
      authGate.classList.add('hidden');
      document.getElementById('register').scrollIntoView({ behavior: 'smooth' });
    });
  });

  authTabSignIn.addEventListener('click', () => {
    authTabSignIn.classList.add('bg-kano-900', 'text-white');
    authTabSignIn.classList.remove('text-kano-900', 'hover:bg-sky-100');
    authTabRegister.classList.remove('bg-kano-900', 'text-white');
    authTabRegister.classList.add('text-kano-900', 'hover:bg-sky-100');
    signInForm.classList.remove('hidden');
    authRegisterPrompt.classList.add('hidden');
  });

  authTabRegister.addEventListener('click', () => {
    authTabRegister.classList.add('bg-kano-900', 'text-white');
    authTabRegister.classList.remove('text-kano-900', 'hover:bg-sky-100');
    authTabSignIn.classList.remove('bg-kano-900', 'text-white');
    authTabSignIn.classList.add('text-kano-900', 'hover:bg-sky-100');
    signInForm.classList.add('hidden');
    authRegisterPrompt.classList.remove('hidden');
  });

  goToRegisterBtn.addEventListener('click', () => {
    authGate.classList.add('hidden');
    document.getElementById('register').scrollIntoView({ behavior: 'smooth' });
  });

  signInForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    signInSubmitBtn.disabled = true;
    signInSubmitBtn.textContent = 'Signing In...';

    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'signin',
          membershipId: signInMembershipId.value.trim(),
          phone: signInPhone.value.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Sign in failed.');
      }

      const member = {
        ...data.member,
        photoData: data.member.photoPath,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(member));
      renderMemberState(member);
      authGate.classList.add('hidden');
      showToast(`Welcome back, ${member.fullName}!`);
      document.getElementById('id-card').scrollIntoView({ behavior: 'smooth' });
    } catch (err) {
      showToast(err.message || 'Unable to sign in.', 'error');
    } finally {
      signInSubmitBtn.disabled = false;
      signInSubmitBtn.textContent = 'Sign In to My Portal';
    }
  });

  function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    const bgClass =
      type === 'error'
        ? 'bg-red-600 text-white border-red-700'
        : 'bg-kano-900 text-white border-gold-500';
    toast.className = `pointer-events-auto px-4 py-3 rounded-xl shadow-xl border-l-4 text-xs sm:text-sm font-semibold transition-all duration-300 ${bgClass}`;
    toast.textContent = message;
    toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('opacity-0', 'translate-y-[-6px]');
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }

  function formatDateDisplay(isoDate) {
    if (!isoDate) return '';
    const date = new Date(isoDate + 'T00:00:00');
    if (Number.isNaN(date.getTime())) return isoDate;
    return date.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  function setPhotoPreview(src, statusText) {
    currentPhotoDataUrl = src;
    photoPreview.src = src;
    photoPreview.classList.remove('hidden');
    photoPlaceholder.classList.add('hidden');
    photoStatus.textContent = statusText;
  }

  function clearPhotoPreview() {
    currentPhotoDataUrl = '';
    photoPreview.src = '';
    photoPreview.classList.add('hidden');
    photoPlaceholder.classList.remove('hidden');
    photoStatus.textContent = '';
  }

  function handleFileSelection(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      if (typeof e.target?.result === 'string') {
        setPhotoPreview(e.target.result, 'Photo attached successfully.');
      }
    };
    reader.readAsDataURL(file);
  }

  function stopCamera() {
    if (cameraStream) {
      cameraStream.getTracks().forEach((track) => track.stop());
      cameraStream = null;
    }
    cameraVideo.srcObject = null;
    cameraModal.classList.add('hidden');
  }

  async function openCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      cameraFileInput.click();
      return;
    }
    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: false,
      });
      cameraVideo.srcObject = cameraStream;
      cameraModal.classList.remove('hidden');
    } catch {
      cameraFileInput.click();
    }
  }

  function renderMemberState(member) {
    currentMember = member;
    if (!member) {
      idCardEmptyState.classList.remove('hidden');
      idCardGeneratedState.classList.add('hidden');
      messageLockedState.classList.remove('hidden');
      messageForm.classList.add('hidden');
      return;
    }

    const photoSrc = member.photoData || member.photoPath || '';
    cardPhoto.src = photoSrc;
    cardFullName.textContent = member.fullName;
    cardMembershipId.textContent = member.membershipId;
    cardOccupation.textContent = member.occupation;
    cardPhone.textContent = member.phone;
    cardAddress.textContent = member.address;
    cardDob.textContent = formatDateDisplay(member.dob);
    cardDateIssued.textContent = member.dateIssued || formatDateDisplay(new Date().toISOString().slice(0, 10));

    idCardEmptyState.classList.add('hidden');
    idCardGeneratedState.classList.remove('hidden');

    msgSenderName.textContent = member.fullName;
    msgSenderId.textContent = member.membershipId;
    messageLockedState.classList.add('hidden');
    messageForm.classList.remove('hidden');
  }

  async function loadMessages() {
    try {
      const res = await fetch(`${API_URL}?action=get_messages`);
      const data = await res.json();
      if (!data.success) return;

      const items = data.messages || [];
      msgCountBadge.textContent = String(items.length);

      if (items.length === 0) {
        messagesList.innerHTML = '<p class="text-slate-500 text-sm">No messages or reports submitted yet.</p>';
        return;
      }

      messagesList.innerHTML = '';
      items.forEach((item) => {
        const card = document.createElement('div');
        card.className = 'p-4 rounded-2xl bg-sky-50/70 border border-sky-200 space-y-1.5';

        const header = document.createElement('div');
        header.className = 'flex items-center justify-between gap-2';

        const badge = document.createElement('span');
        badge.className = 'px-2.5 py-0.5 rounded-full bg-kano-900 text-gold-400 text-[11px] font-bold';
        badge.textContent = item.category;

        const time = document.createElement('span');
        time.className = 'text-[11px] text-slate-500 font-medium';
        time.textContent = item.createdAt;

        header.appendChild(badge);
        header.appendChild(time);

        const body = document.createElement('p');
        body.className = 'text-xs sm:text-sm text-kano-900 font-medium leading-relaxed';
        body.textContent = item.message;

        const footer = document.createElement('div');
        footer.className = 'text-[11px] text-slate-500 font-semibold pt-1';
        footer.textContent = `${item.fullName} (${item.membershipId})`;

        card.appendChild(header);
        card.appendChild(body);
        card.appendChild(footer);
        messagesList.appendChild(card);
      });
    } catch {
      // Keep existing UI state if offline
    }
  }

  function downloadIdCardPng() {
    if (!currentMember) return;

    const canvas = document.createElement('canvas');
    canvas.width = 1000;
    canvas.height = 600;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Card Background
    const bgGrad = ctx.createLinearGradient(0, 0, 1000, 600);
    bgGrad.addColorStop(0, '#FFFFFF');
    bgGrad.addColorStop(1, '#E0F2FE');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 1000, 600);

    // Top Banner
    const topGrad = ctx.createLinearGradient(0, 0, 1000, 130);
    topGrad.addColorStop(0, '#09182e');
    topGrad.addColorStop(1, '#16335E');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, 1000, 130);

    // Gold Accent Line
    ctx.fillStyle = '#D4A017';
    ctx.fillRect(0, 130, 1000, 8);

    // Header Text
    ctx.fillStyle = '#E6B83C';
    ctx.font = 'bold 18px Inter, Arial, sans-serif';
    ctx.fillText('OFFICIAL MEMBERSHIP ID CARD', 40, 42);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 30px Inter, Arial, sans-serif';
    ctx.fillText('Muhyi Magaji Rimin Gado Supporters', 40, 82);

    ctx.fillStyle = '#BAE6FD';
    ctx.font = '600 17px Inter, Arial, sans-serif';
    ctx.fillText('Anti-Drug Abuse & Anti-Thuggery • Kano State, Nigeria', 40, 112);

    // Bottom Bar
    ctx.fillStyle = '#09182e';
    ctx.fillRect(0, 545, 1000, 55);
    ctx.fillStyle = '#E6B83C';
    ctx.font = 'bold 16px Inter, Arial, sans-serif';
    ctx.fillText('No Drug Abuse • No Trafficking • No Thuggery', 40, 578);
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'right';
    ctx.fillText('Kano State, Nigeria', 960, 578);
    ctx.textAlign = 'left';

    // Photo Frame
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#0F2544';
    ctx.lineWidth = 4;
    ctx.fillRect(45, 170, 220, 260);
    ctx.strokeRect(45, 170, 220, 260);

    // Verified Badge
    ctx.fillStyle = '#0F2544';
    ctx.fillRect(65, 448, 180, 34);
    ctx.fillStyle = '#E6B83C';
    ctx.font = 'bold 14px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VERIFIED MEMBER', 155, 470);
    ctx.textAlign = 'left';

    // Right Column Details
    const x = 305;
    ctx.fillStyle = '#64748B';
    ctx.font = 'bold 14px Inter, Arial, sans-serif';
    ctx.fillText('FULL NAME', x, 190);
    ctx.fillStyle = '#0F2544';
    ctx.font = 'bold 28px Inter, Arial, sans-serif';
    ctx.fillText(currentMember.fullName, x, 222);

    // Membership ID Box
    ctx.fillStyle = '#E0F2FE';
    ctx.strokeStyle = '#7DD3FC';
    ctx.lineWidth = 2;
    ctx.fillRect(x, 242, 650, 70);
    ctx.strokeRect(x, 242, 650, 70);

    ctx.fillStyle = '#16335E';
    ctx.font = 'bold 13px Inter, Arial, sans-serif';
    ctx.fillText('MEMBERSHIP ID NUMBER', x + 18, 266);
    ctx.fillStyle = '#09182e';
    ctx.font = 'bold 24px Inter, Arial, sans-serif';
    ctx.fillText(currentMember.membershipId, x + 18, 298);

    // Grid Fields
    ctx.fillStyle = '#64748B';
    ctx.font = 'bold 13px Inter, Arial, sans-serif';
    ctx.fillText('OCCUPATION', x, 345);
    ctx.fillText('PHONE NUMBER', x + 340, 345);
    ctx.fillStyle = '#0F2544';
    ctx.font = 'bold 20px Inter, Arial, sans-serif';
    ctx.fillText(currentMember.occupation, x, 372);
    ctx.fillText(currentMember.phone, x + 340, 372);

    ctx.fillStyle = '#64748B';
    ctx.font = 'bold 13px Inter, Arial, sans-serif';
    ctx.fillText('ADDRESS / LGA', x, 412);
    ctx.fillStyle = '#0F2544';
    ctx.font = 'bold 20px Inter, Arial, sans-serif';
    ctx.fillText(currentMember.address, x, 439);

    ctx.fillStyle = '#64748B';
    ctx.font = 'bold 13px Inter, Arial, sans-serif';
    ctx.fillText('DATE OF BIRTH', x, 478);
    ctx.fillText('DATE ISSUED', x + 340, 478);
    ctx.fillStyle = '#0F2544';
    ctx.font = 'bold 20px Inter, Arial, sans-serif';
    ctx.fillText(formatDateDisplay(currentMember.dob), x, 505);
    ctx.fillText(currentMember.dateIssued || '', x + 340, 505);

    const finalizeDownload = () => {
      const link = document.createElement('a');
      link.download = `${currentMember.membershipId}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      showToast('Membership ID Card downloaded as PNG.');
    };

    const photoSrc = currentMember.photoData || currentMember.photoPath || '';
    if (photoSrc) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        ctx.drawImage(img, 49, 174, 212, 252);
        finalizeDownload();
      };
      img.onerror = finalizeDownload;
      img.src = photoSrc;
    } else {
      finalizeDownload();
    }
  }

  // Event Listeners
  mobileMenuBtn.addEventListener('click', () => {
    mobileMenu.classList.toggle('hidden');
  });

  document.querySelectorAll('.mobile-nav-link').forEach((link) => {
    link.addEventListener('click', () => {
      mobileMenu.classList.add('hidden');
    });
  });

  openCameraBtn.addEventListener('click', openCamera);
  openGalleryBtn.addEventListener('click', () => galleryFileInput.click());

  cameraFileInput.addEventListener('change', (e) => {
    handleFileSelection(e.target.files?.[0]);
  });

  galleryFileInput.addEventListener('change', (e) => {
    handleFileSelection(e.target.files?.[0]);
  });

  capturePhotoBtn.addEventListener('click', () => {
    if (!cameraVideo.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = cameraVideo.videoWidth;
    canvas.height = cameraVideo.videoHeight;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(cameraVideo, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      setPhotoPreview(dataUrl, 'Photo attached successfully.');
    }
    stopCamera();
  });

  closeCameraBtn.addEventListener('click', stopCamera);
  cancelCameraBtn.addEventListener('click', stopCamera);

  registrationForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const photoToSend = currentPhotoDataUrl || (isEditingExisting && currentMember ? currentMember.photoPath : '');
    if (!photoToSend) {
      showToast('Please attach a passport photo using Camera or Gallery.', 'error');
      return;
    }

    submitRegistrationBtn.disabled = true;
    submitRegistrationBtn.textContent = 'Saving Registration...';

    const payload = {
      action: isEditingExisting && currentMember ? 'update_member' : 'register',
      membershipId: isEditingExisting && currentMember ? currentMember.membershipId : undefined,
      fullName: fullNameInput.value.trim(),
      dob: dobInput.value,
      phone: phoneInput.value.trim(),
      address: addressInput.value.trim(),
      occupation: occupationInput.value.trim(),
      photo: currentPhotoDataUrl || '',
    };

    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Registration failed.');
      }

      const savedMember = {
        ...data.member,
        photoData: currentPhotoDataUrl || currentMember?.photoData || data.member.photoPath,
      };

      localStorage.setItem(STORAGE_KEY, JSON.stringify(savedMember));
      isEditingExisting = false;
      renderMemberState(savedMember);
      showToast(`Registration successful! ID: ${savedMember.membershipId}`);
      document.getElementById('id-card').scrollIntoView({ behavior: 'smooth' });
    } catch (err) {
      showToast(err.message || 'Unable to complete registration.', 'error');
    } finally {
      submitRegistrationBtn.disabled = false;
      submitRegistrationBtn.textContent = 'Complete Registration & Generate ID';
    }
  });

  downloadIdBtn.addEventListener('click', downloadIdCardPng);
  printIdBtn.addEventListener('click', () => window.print());

  editDetailsBtn.addEventListener('click', () => {
    if (!currentMember) return;
    isEditingExisting = true;
    fullNameInput.value = currentMember.fullName;
    dobInput.value = currentMember.dob;
    phoneInput.value = currentMember.phone;
    addressInput.value = currentMember.address;
    occupationInput.value = currentMember.occupation;

    const existingPhoto = currentMember.photoData || currentMember.photoPath || '';
    if (existingPhoto) {
      setPhotoPreview(existingPhoto, 'Current saved photo.');
    }
    document.getElementById('register').scrollIntoView({ behavior: 'smooth' });
  });

  newMemberBtn.addEventListener('click', () => {
    isEditingExisting = false;
    currentMember = null;
    localStorage.removeItem(STORAGE_KEY);
    registrationForm.reset();
    clearPhotoPreview();
    renderMemberState(null);
    showToast('Ready for new member registration.');
    document.getElementById('register').scrollIntoView({ behavior: 'smooth' });
  });

  messageForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentMember) {
      showToast('Please register as a member first.', 'error');
      return;
    }

    const payload = {
      action: 'submit_message',
      membershipId: currentMember.membershipId,
      fullName: currentMember.fullName,
      category: messageCategory.value,
      message: messageBody.value.trim(),
    };

    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to submit message.');
      }

      messageBody.value = '';
      showToast('Your message / report has been submitted.');
      await loadMessages();
    } catch (err) {
      showToast(err.message || 'Unable to submit message.', 'error');
    }
  });

  // Initialize from localStorage & backend
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      renderMemberState(JSON.parse(saved));
    }
  } catch {
    localStorage.removeItem(STORAGE_KEY);
  }
  updateGateState();
  loadMessages();
})();
