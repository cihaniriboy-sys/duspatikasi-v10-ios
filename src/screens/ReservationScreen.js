import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  Modal,
  Image,
  Switch,
  Linking,
  Share,
  Platform,
  SafeAreaView,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SHADOWS, TYPOGRAPHY as FONTS , useTheme } from '../theme';
import { BASE_URL } from '../api';
import OfflineQrCode from '../components/OfflineQrCode';
import VoucherModal from '../components/VoucherModal';

export default function ReservationScreen({ tour, user, onBack, onComplete }) {
  const { isDark, colors } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const [step, setStep] = useState(1);
  const dates = tour?.dates || [];
  const initialDateIdx = Math.max(
    0,
    dates.findIndex((d) => d.baslangic_tarihi === tour?.selectedDate)
  );
  const [selectedDateIdx, setSelectedDateIdx] = useState(initialDateIdx);
  const activeDate = dates[selectedDateIdx] || null;
  const hotels = activeDate?.oteller || [];
  const initialHotelIdx = Math.max(
    0,
    hotels.findIndex(
      (h) =>
        (tour?.selectedHotelId && Number(h.id) === Number(tour.selectedHotelId)) ||
        (tour?.selectedHotel && h.otel_adi === tour.selectedHotel)
    )
  );
  const [selectedHotelIdx, setSelectedHotelIdx] = useState(initialHotelIdx);
  const activeHotel = hotels[selectedHotelIdx] || null;

  const isDayTrip = dates.length === 0 && hotels.length === 0;
  const [dateOpen, setDateOpen] = useState(false);
  const [guestOpen, setGuestOpen] = useState(false);
  const [roomList, setRoomList] = useState([
    { adults: Number(tour?.adults || 2), child06: 0, child712: 0 },
  ]);

  const [adsoyad, setAdsoyad] = useState(user ? `${user.ad || ''} ${user.soyad || ''}`.trim() : '');
  const [email, setEmail] = useState(user?.email || '');
  const [telefon, setTelefon] = useState(user?.telefon || '');
  const [ulke, setUlke] = useState(user?.ulke || 'Türkiye');
  const [sehir, setSehir] = useState(user?.sehir || '');
  const [adres, setAdres] = useState(user?.adres || '');
  const [faturaFarkli, setFaturaFarkli] = useState(false);
  const [faturaUnvan, setFaturaUnvan] = useState('');
  const [faturaVd, setFaturaVd] = useState('');
  const [faturaVno, setFaturaVno] = useState('');
  const [faturaAdres, setFaturaAdres] = useState('');
  const [notlar, setNotlar] = useState('');
  const [gateway, setGateway] = useState('beni_arayin');
  const [payMethods, setPayMethods] = useState([{ key: 'beni_arayin', label: 'Beni Arayın' }]);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [currencyRates, setCurrencyRates] = useState({ TRY: 1, EUR: 38, USD: 35, GBP: 44 });
  const [kuponKod, setKuponKod] = useState('');
  const [kuponDiscount, setKuponDiscount] = useState(0);
  const [kuponMsg, setKuponMsg] = useState('');
  const [usePoints, setUsePoints] = useState(false);
  const [openSection, setOpenSection] = useState('contact'); // 'contact' | 'guests' | 'discounts' | 'payment'
  const [openGuestIdx, setOpenGuestIdx] = useState(0);
  const [kvkkAccepted, setKvkkAccepted] = useState(false);
  const [formError, setFormError] = useState('');
  const [resultData, setResultData] = useState(null);
  const [selectModal, setSelectModal] = useState(null); // { gIdx, field, title, options }
  const [binInfo, setBinInfo] = useState(null);
  const [binLoading, setBinLoading] = useState(false);
  const [selectedInstallment, setSelectedInstallment] = useState(1);
  const [cardName, setCardName] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpMonth, setCardExpMonth] = useState('12');
  const [cardExpYear, setCardExpYear] = useState('28');
  const [cardCvv, setCardCvv] = useState('');
  const [lastBinQueried, setLastBinQueried] = useState('');
  const [vbTestMode, setVbTestMode] = useState(false);
  const [garTestMode, setGarTestMode] = useState(false);
  const [serverTestCards, setServerTestCards] = useState(null);
  const [threeDState, setThreeDState] = useState({ visible: false, url: '', token: '' });
  const [paymentPaid, setPaymentPaid] = useState(false);
  const [voucherOpen, setVoucherOpen] = useState(false);

  useEffect(() => {
    fetch(`${BASE_URL}/api/reservation/payment-methods`)
      .then((r) => r.json())
      .then((res) => {
        let list = [];
        if (Array.isArray(res?.methods) && res.methods.length > 0) {
          list = res.methods;
        } else if (res?.ok && res.payment_methods) {
          const pm = res.payment_methods;
          if (pm.iyzico?.aktif == 1 || pm.paytr?.aktif == 1 || pm.vakifbank?.aktif == 1 || pm.garanti?.aktif == 1) {
            list.push({
              key: 'kredi_karti',
              label: 'Kredi Kartı ile Ödeme',
              desc: 'Güvenli 3D Secure ödeme ekranına yönlendirileceksiniz.',
            });
          }
          if (pm.beni_arayin === undefined || pm.beni_arayin?.aktif === undefined || pm.beni_arayin?.aktif == 1) {
            list.push({
              key: 'beni_arayin',
              label: pm.beni_arayin?.baslik || 'Beni Arayın',
              desc: pm.beni_arayin?.aciklama || 'Rezervasyonunuzu tamamladıktan sonra ödeme için sizi arayacağız.',
            });
          }
          if (pm.havale === undefined || pm.havale?.aktif === undefined || pm.havale?.aktif == 1) {
            list.push({
              key: 'havale',
              label: pm.havale?.baslik || 'Banka Havalesi / EFT',
              desc: pm.havale?.aciklama || 'Rezervasyon sonrası banka hesap bilgileri ekranınızda gösterilecektir.',
            });
          }
          if (pm.ofis?.aktif == 1) {
            list.push({
              key: 'ofis',
              label: pm.ofis?.baslik || 'Acente Ofisinde Ödeme (Nakit / POS)',
              desc: pm.ofis?.aciklama || 'Ofisimizde nakit veya POS ile ödeyebilirsiniz.',
            });
          }
        }
        if (list.length > 0) {
          setPayMethods(list);
          const hasBeni = list.find((m) => m.key === 'beni_arayin');
          setGateway(hasBeni ? 'beni_arayin' : list[0].key);
        }
        if (Array.isArray(res?.bank_accounts)) {
          setBankAccounts(res.bank_accounts);
        }
        if (res?.currency_rates && typeof res.currency_rates === 'object') {
          setCurrencyRates(res.currency_rates);
        }
        setVbTestMode(Boolean(res?.vb_test_mode));
        setGarTestMode(Boolean(res?.gar_test_mode));
        if (res?.test_cards) {
          setServerTestCards(res.test_cards);
        }
      })
      .catch(() => {});
    fetch(`${BASE_URL}/api/auth/contracts`)
      .then((r) => r.json())
      .then((c) => {
        if (c?.ok) {
          setContractsData({
            paket_tur: String(c.paket_tur || c.kullanim || ''),
            kvkk: String(c.kvkk || ''),
          });
        }
      })
      .catch(() => {});
  }, []);
  const [kvkkModalOpen, setKvkkModalOpen] = useState(false);
  const [contractType, setContractType] = useState('tur'); // 'tur' | 'kvkk'
  const [contractScrolledToEnd, setContractScrolledToEnd] = useState(false);
  const [turAccepted, setTurAccepted] = useState(false);
  const [kvkkDocAccepted, setKvkkDocAccepted] = useState(false);
  const contractScrollRef = useRef(null);
  const [contractsData, setContractsData] = useState({ paket_tur: '', kvkk: '' });
  const [guests, setGuests] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const boardingOptions = useMemo(() => {
    const raw = String(tour?.binis_yerleri || tour?.cikislar || '').trim();
    if (!raw) return ['Merkez', 'Havalimanı', 'Otogar', 'Diğer'];
    const cleaned = raw
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/?(p|div|li|ul|ol)[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&');
    const items = cleaned
      .split(/[\n,;|•]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    return items.length > 0 ? Array.from(new Set(items)) : ['Merkez', 'Havalimanı', 'Otogar', 'Diğer'];
  }, [tour?.binis_yerleri, tour?.cikislar]);

  const goToStep2 = () => {
    const defaultBinis = boardingOptions[0] || 'Merkez';
    const list = [];
    roomList.forEach((rm, rIdx) => {
      for (let i = 0; i < rm.adults; i++) {
        list.push({
          oda: rIdx + 1,
          tip: 'Yetişkin',
          ad: rIdx === 0 && i === 0 && user?.ad ? user.ad : '',
          soyad: rIdx === 0 && i === 0 && user?.soyad ? user.soyad : '',
          email: rIdx === 0 && i === 0 && user?.email ? user.email : '',
          telefon: rIdx === 0 && i === 0 && user?.telefon ? user.telefon : '',
          tc: rIdx === 0 && i === 0 && user?.tcno ? user.tcno : '',
          cinsiyet: 'Erkek',
          binisyeri: defaultBinis,
          dogum_tarihi: '',
        });
      }
      for (let i = 0; i < rm.child06 + rm.child712; i++) {
        list.push({
          oda: rIdx + 1,
          tip: i < rm.child06 ? 'Çocuk (0-6 Yaş)' : 'Çocuk (7-12 Yaş)',
          ad: '',
          soyad: '',
          tc: '',
          cinsiyet: 'Erkek',
          binisyeri: defaultBinis,
          dogum_tarihi: '',
        });
      }
    });
    setGuests(list);
    setStep(2);
  };

  const updateGuest = (idx, field, val) => {
    setGuests((prev) => prev.map((g, i) => (i === idx ? { ...g, [field]: val } : g)));
  };

  const fillTestReservation = () => {
    const firstNamesM = ['Ahmet', 'Mehmet', 'Mustafa', 'Emre', 'Can', 'Burak'];
    const firstNamesF = ['Ayşe', 'Fatma', 'Zeynep', 'Elif', 'Selin', 'Deniz'];
    const childNames = ['Ege', 'Ela', 'Mira', 'Kerem', 'Defne', 'Arda'];
    const lastNames = ['Yılmaz', 'Kaya', 'Demir', 'Çelik', 'Şahin', 'Yıldız'];

    const baseName = user ? `${user.ad || ''} ${user.soyad || ''}`.trim() : '';
    setAdsoyad(baseName || 'Ahmet Yılmaz');
    setEmail(user?.email || 'test.rezervasyon@duspatikasi.com');
    setTelefon(user?.telefon || '05321234567');
    setUlke(user?.ulke || 'Türkiye');
    setSehir(user?.sehir || 'İstanbul');
    setAdres(user?.adres || 'Kadıköy, Bağdat Cad. No:42');
    setNotlar('Mobil uygulama test rezervasyonu');

    setGuests((prev) =>
      prev.map((g, idx) => {
        const isChild = String(g.tip || '').toLowerCase().includes('çocuk');
        const is06 = String(g.tip || '').includes('0-6');
        const gender = idx % 2 === 0 ? 'Erkek' : 'Kadın';
        const ad =
          idx === 0 && user?.ad
            ? user.ad
            : isChild
            ? childNames[idx % childNames.length]
            : gender === 'Erkek'
            ? firstNamesM[idx % firstNamesM.length]
            : firstNamesF[idx % firstNamesF.length];
        const soyad =
          idx === 0 && user?.soyad ? user.soyad : lastNames[idx % lastNames.length];
        const tc =
          idx === 0 && user?.tcno
            ? user.tcno
            : String(10000000146 + idx * 100);
        const dob = isChild
          ? is06
            ? '12.05.2022'
            : '20.08.2017'
          : `${String(10 + (idx % 18)).padStart(2, '0')}.${String((idx % 9) + 1).padStart(2, '0')}.199${idx % 10}`;
        const defaultBinis = boardingOptions[0] || 'Merkez';

        return {
          ...g,
          ad,
          soyad,
          tc,
          cinsiyet: gender,
          binisyeri: g.binisyeri && boardingOptions.includes(g.binisyeri) ? g.binisyeri : defaultBinis,
          dogum_tarihi: dob,
          email: idx === 0 ? (user?.email || 'test.rezervasyon@duspatikasi.com') : (g.email || ''),
          telefon: idx === 0 ? (user?.telefon || '05321234567') : (g.telefon || `0532123456${(idx % 9) + 1}`),
        };
      })
    );
    setTurAccepted(true);
    setKvkkDocAccepted(true);
    setKvkkAccepted(true);
    setFormError('');
  };

  const unitPrice =
    (activeHotel?.kisi_basi > 0 ? Number(activeHotel.kisi_basi) : 0) ||
    Number(tour?.fiyat || 0);
  const singlePrice = Number(activeHotel?.tek_kisi || activeHotel?.single || unitPrice);
  const triplePrice = Number(activeHotel?.uc_kisi || unitPrice * 3);
  const childPrice = Number(activeHotel?.cocuk || 0);

  const totalAdults = roomList.reduce((s, r) => s + r.adults, 0);
  const totalChildren = roomList.reduce((s, r) => s + r.child06 + r.child712, 0);

  const total = roomList.reduce((sum, r) => {
    let rPrice = 0;
    if (isDayTrip) {
      rPrice = unitPrice * r.adults;
    } else if (r.adults === 1) {
      rPrice = singlePrice;
    } else if (r.adults === 2) {
      rPrice = unitPrice * 2;
    } else if (r.adults === 3) {
      rPrice = triplePrice;
    } else {
      rPrice = unitPrice * r.adults;
    }
    if (childPrice > 0) rPrice += childPrice * (r.child06 + r.child712);
    return sum + rPrice;
  }, 0);

  const updateRoom = (idx, field, delta, minVal = 0, maxVal = 6) => {
    setRoomList((prev) =>
      prev.map((r, i) =>
        i === idx ? { ...r, [field]: Math.max(minVal, Math.min(maxVal, r[field] + delta)) } : r
      )
    );
  };

  const rawPara = String(tour?.parabirim || 'TRY').trim().toUpperCase();
  const tourPara = rawPara === 'TL' ? 'TRY' : rawPara;
  const curRate = tourPara === 'TRY' ? 1 : Number(currencyRates[tourPara] || 1);

  const availablePoints = Number(user?.puan || 0);
  const pointsValueInTourCur = tourPara === 'TRY' ? availablePoints : Number((availablePoints / curRate).toFixed(2));
  const pointsDiscount = usePoints && availablePoints > 0 ? Math.min(Math.max(0, total - kuponDiscount), pointsValueInTourCur) : 0;
  const usedPointsCount = usePoints && pointsDiscount > 0 ? (tourPara === 'TRY' ? Math.floor(pointsDiscount) : Math.min(availablePoints, Math.round(pointsDiscount * curRate))) : 0;
  const finalTotal = Math.max(0, total - kuponDiscount - pointsDiscount);
  const tryEquivalentTotal = Number((finalTotal * curRate).toFixed(2));

  const checkLuhnClient = (num) => {
    let s = 0;
    let alt = false;
    for (let i = num.length - 1; i >= 0; i--) {
      let d = parseInt(num.charAt(i), 10);
      if (alt) {
        d *= 2;
        if (d > 9) d -= 9;
      }
      s += d;
      alt = !alt;
    }
    return s % 10 === 0;
  };

  const handleCardNumberChange = async (val) => {
    const digits = String(val || '').replace(/\D/g, '').slice(0, 16);
    const formatted = digits.replace(/(.{4})/g, '$1 ').trim();
    setCardNumber(formatted);
    if (digits.length < 6) {
      setLastBinQueried('');
      setBinInfo(null);
      setSelectedInstallment(1);
      return;
    }
    const bin6 = digits.slice(0, 6);
    if (bin6 === lastBinQueried) return;
    setLastBinQueried(bin6);
    setBinLoading(true);
    try {
      const form = new URLSearchParams();
      form.append('bin', bin6);
      form.append('tutar', String(tryEquivalentTotal || finalTotal || 0));
      form.append('tur_id', String(tour?.id || 0));
      const r = await fetch(`${BASE_URL}/rezervasyon/bin-taksit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      }).then((res) => res.json());
      if (r?.success) {
        setBinInfo(r);
        setSelectedInstallment(Array.isArray(r.options) && r.options.length > 0 ? r.options[0].taksit : 1);
      } else {
        setBinInfo(null);
      }
    } catch {
      setBinInfo(null);
    } finally {
      setBinLoading(false);
    }
  };

  const fillTestCard = (pan, name, month, year, cvv) => {
    setCardName(name);
    setCardExpMonth(month);
    setCardExpYear(year);
    setCardCvv(cvv);
    setLastBinQueried('');
    handleCardNumberChange(pan);
  };

  const handleCheckCoupon = async () => {
    setKuponMsg('');
    if (!kuponKod.trim()) return;
    try {
      const r = await fetch(`${BASE_URL}/api/reservation/check-coupon`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: kuponKod.trim(), total }),
      }).then((res) => res.json());
      if (r?.ok) {
        setKuponDiscount(Number(r.discount || 0));
        setKuponMsg(`Kupon uygulandı (-${r.discount} ${tour?.parabirim || 'EUR'})`);
      } else {
        setKuponDiscount(0);
        setKuponMsg(r?.error || 'Geçersiz kupon kodu.');
      }
    } catch {
      setKuponMsg('Kupon kontrol edilemedi.');
    }
  };

  const handleSubmit = async () => {
    setFormError('');
    if (!adsoyad.trim() || !email.trim() || !telefon.trim() || !ulke.trim() || !sehir.trim()) {
      const msg = 'Lütfen Ad Soyad, Telefon, E-Posta, Ülke ve Şehir alanlarını doldurunuz.';
      setOpenSection('contact');
      setFormError(msg);
      Alert.alert('Eksik Bilgi', msg);
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      const msg = 'Lütfen geçerli bir e-posta adresi giriniz.';
      setOpenSection('contact');
      setFormError(msg);
      Alert.alert('Geçersiz E-Posta', msg);
      return;
    }
    if (telefon.replace(/\D/g, '').length < 10) {
      const msg = 'Lütfen geçerli bir telefon numarası giriniz (en az 10 hane).';
      setOpenSection('contact');
      setFormError(msg);
      Alert.alert('Geçersiz Telefon', msg);
      return;
    }
    const missingGuestIdx = guests.findIndex((g) => !String(g.ad || '').trim() || !String(g.soyad || '').trim());
    if (missingGuestIdx >= 0) {
      const msg = `Lütfen ${missingGuestIdx + 1}. yolcunun Ad ve Soyad bilgilerini doldurunuz.`;
      setOpenSection('guests');
      setOpenGuestIdx(missingGuestIdx);
      setFormError(msg);
      Alert.alert('Eksik Yolcu Bilgisi', msg);
      return;
    }
    if (!kvkkAccepted) {
      const msg = 'Lütfen KVKK ve Mesafeli Satış Sözleşmesini okuyup onaylayınız.';
      setOpenSection('payment');
      setFormError(msg);
      Alert.alert('Sözleşme Onayı', msg);
      return;
    }
    if (gateway === 'kredi_karti') {
      const panDigits = cardNumber.replace(/\D/g, '');
      const expM = parseInt(cardExpMonth, 10) || 0;
      const expY = 2000 + (parseInt(cardExpYear, 10) || 0);
      const now = new Date();
      const sandboxCards = ['4921307043416839', '4543600299100712', '5549600732695519', '5549602763692019'];
      const luhnOk = checkLuhnClient(panDigits) || ((vbTestMode || garTestMode) && sandboxCards.includes(panDigits));

      let cardErr = '';
      if (cardName.trim().length < 3) {
        cardErr = 'Lütfen kart sahibinin adını ve soyadını eksiksiz giriniz.';
      } else if (panDigits.length < 13 || panDigits.length > 19 || !luhnOk) {
        cardErr = 'Geçersiz kredi kartı numarası. Lütfen kontrol edip tekrar deneyiniz.';
      } else if (expM < 1 || expM > 12 || expY < now.getFullYear() || (expY === now.getFullYear() && expM < now.getMonth() + 1)) {
        cardErr = 'Kartınızın son kullanma tarihi geçmiş veya geçersiz.';
      } else if (cardCvv.replace(/\D/g, '').length < 3) {
        cardErr = 'Güvenlik kodu (CVV) 3 veya 4 haneli olmalıdır.';
      }
      if (cardErr) {
        setOpenSection('payment');
        setFormError(cardErr);
        Alert.alert('Kart Bilgisi Hatası', cardErr);
        return;
      }
    }

    setSubmitting(true);
    try {
      const commonPayload = {
        tur_id: tour.id,
        otel_id: activeHotel?.id || tour?.selectedHotelId || 0,
        otel_adi: activeHotel?.otel_adi || tour?.selectedHotel || '',
        user_id: user?.id || null,
        adsoyad,
        email,
        telefon,
        ulke,
        sehir,
        adres,
        fatura_farkli: faturaFarkli ? 1 : 0,
        fatura_unvan: faturaFarkli ? faturaUnvan : '',
        fatura_vergi_dairesi: faturaFarkli ? faturaVd : '',
        fatura_vergi_no: faturaFarkli ? faturaVno : '',
        fatura_adres: faturaFarkli ? faturaAdres : '',
        tur_tarihi: activeDate?.raw_tarih || activeDate?.baslangic_tarihi || tour?.selectedDate || '',
        yetiskin_sayi: totalAdults,
        cocuk_sayi: totalChildren,
        toplam_tutar: finalTotal,
        parabirim: tour.parabirim || 'TRY',
        payment_gateway: gateway,
        kupon_kodu: kuponDiscount > 0 ? kuponKod.trim() : '',
        kupon_indirim: kuponDiscount,
        kullanilan_puan: usedPointsCount,
        puan_indirim: pointsDiscount,
        misafirler: guests,
        notlar,
      };

      if (gateway === 'kredi_karti') {
        const startRes = await fetch(`${BASE_URL}/api/reservation/start-3d`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...commonPayload,
            cardadsoyad: cardName.trim(),
            pan: cardNumber.replace(/\D/g, ''),
            exp_month: cardExpMonth,
            exp_year: cardExpYear,
            cvv: cardCvv.replace(/\D/g, ''),
            brand_name: binInfo?.brand_name || '100',
            pos_gateway: binInfo?.pos_gateway || 'vakifbank',
            installment: selectedInstallment || 1,
          }),
        }).then((r) => r.json());

        if (!startRes?.ok || !startRes?.three_d_url) {
          const err = startRes?.error || '3D Secure başlatılamadı.';
          setFormError(err);
          Alert.alert('Ödeme Hatası', err);
          return;
        }

        setThreeDState({
          visible: true,
          url: startRes.three_d_url,
          token: startRes.token || '',
        });
        return;
      }

      const res = await fetch(`${BASE_URL}/api/reservation/store`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(commonPayload),
      }).then((r) => r.json());

      if (res?.ok) {
        setResultData(res);
        setStep(3);
      } else {
        const err = res?.error || 'Rezervasyon oluşturulamadı.';
        setFormError(err);
        Alert.alert('Hata', err);
      }
    } catch {
      const err = 'Sunucuya bağlanılamadı.';
      setFormError(err);
      Alert.alert('Hata', err);
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (step === 3 && resultData?.reservation_code && !resultData?.voucher) {
      fetch(`${BASE_URL}/api/reservation/query?code=${encodeURIComponent(resultData.reservation_code)}`)
        .then((r) => r.json())
        .then((res) => {
          if (res?.ok && (res.voucher || res.reservation)) {
            setResultData((prev) => (prev ? { ...prev, voucher: res.voucher || res.reservation } : prev));
          }
        })
        .catch(() => {});
    }
  }, [step, resultData?.reservation_code, resultData?.voucher]);

  if (voucherOpen && resultData) {
    const fallbackVoucher = {
      reservation_code: resultData.reservation_code,
      durum: paymentPaid ? 1 : 0,
      tur_adi: tour?.baslik || '',
      tur_id: tour?.id || '',
      tur_tarihi: activeDate?.tarih_metin || activeDate?.baslangic_tarihi || '-',
      tur_gun: tour?.gunkonaklama || '',
      tur_ulasim: tour?.ulasim || '-',
      otel_adi: activeHotel?.otel_adi || '-',
      kisi_sayisi: Array.isArray(guests) ? guests.length : 1,
      payment_gateway:
        gateway === 'beni_arayin'
          ? 'Beni Arayın (Müşteri Temsilcisi)'
          : gateway === 'havale'
          ? 'Banka Havalesi / EFT'
          : gateway === 'ofis'
          ? 'Acente Ofisinde Ödeme'
          : 'Kredi Kartı (3D Secure)',
      adsoyad: (adsoyad || '').trim() || (guests?.[0] ? `${guests[0].ad || ''} ${guests[0].soyad || ''}`.trim() : '-'),
      telefon: telefon || guests?.[0]?.telefon || '-',
      email: email || '',
      adres: [adres, [ulke, sehir].filter(Boolean).join(' / ')].filter(Boolean).join(' ') || '-',
      toplamtutar: Number(finalTotal || 0),
      para_amblem: tour?.para_amblem || tour?.para_birimi || 'TRY',
      kupon_kodu: kuponKod || '',
      kupon_indirim: Number(kuponDiscount || 0),
      kullanilan_puan: usePoints ? Number(usedPointsCount || 0) : 0,
      puan_indirim: usePoints ? Number(pointsDiscount || 0) : 0,
      fatura_farkli: !!faturaFarkli,
      fatura_unvan: faturaUnvan || '',
      fatura_vergi_dairesi: faturaVd || '',
      fatura_vergi_no: faturaVno || '',
      fatura_adres: faturaAdres || '',
      misafirler: Array.isArray(guests) ? guests : [],
      notlar: notlar || '',
    };
    return (
      <VoucherModal
        useSafeArea
        voucher={resultData.voucher || fallbackVoucher}
        onClose={() => setVoucherOpen(false)}
      />
    );
  }

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        {step < 3 ? (
          <TouchableOpacity
            onPress={() => (step === 2 ? setStep(1) : onBack?.())}
            style={styles.backBtn}
          >
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 30 }} />
        )}
        <Text style={styles.headerTitle}>
          {step === 1 ? 'Tur Seçimi' : step === 2 ? 'Yolcu & Ödeme Bilgileri' : 'Rezervasyon Sonucu'}
        </Text>
        <View style={{ width: 32 }} />
      </View>

      {/* Modern Adım Göstergesi */}
      <View style={styles.stepStrip}>
        {[
          { n: 1, label: 'Tur & Tarih' },
          { n: 2, label: 'Yolcu & Ödeme' },
          { n: 3, label: 'Onay' },
        ].map((s, idx) => {
          const active = step === s.n;
          const done = step > s.n;
          return (
            <React.Fragment key={s.n}>
              {idx > 0 && <View style={styles.stepLine} />}
              <View style={styles.stepItem}>
                <View style={[styles.stepDot, active && styles.stepDotActive, done && styles.stepDotDone]}>
                  {done ? (
                    <Ionicons name="checkmark" size={12} color="#FFFFFF" />
                  ) : (
                    <Text style={[styles.stepNum, (active || done) && { color: '#FFFFFF' }]}>{s.n}</Text>
                  )}
                </View>
                <Text style={[styles.stepLbl, active && { color: COLORS.primary, fontWeight: '700' }]} numberOfLines={1}>{s.label}</Text>
              </View>
            </React.Fragment>
          );
        })}
      </View>

      {step === 3 && resultData ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
          {/* ÜST DURUM & VOUCHER QR KARTI */}
          <View style={{ backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 20, alignItems: 'center', gap: 10 }}>
            <View style={{ alignSelf: 'flex-end', backgroundColor: paymentPaid ? '#DCFCE7' : '#FEF3C7', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: paymentPaid ? '#86EFAC' : '#FDE68A' }}>
              <Text style={[{ fontSize: 11, color: paymentPaid ? '#15803D' : '#B45309' }, FONTS.bold]}>
                {paymentPaid ? 'Ödeme Onaylandı' : 'Ödeme Bekliyor'}
              </Text>
            </View>
            <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: (gateway === 'kredi_karti' && !paymentPaid) ? '#EFF6FF' : '#ECFDF5', alignItems: 'center', justifyContent: 'center', marginTop: -8 }}>
              <Ionicons name={(gateway === 'kredi_karti' && !paymentPaid) ? 'card' : 'checkmark-circle'} size={40} color={(gateway === 'kredi_karti' && !paymentPaid) ? '#1D4ED8' : '#15804E'} />
            </View>
            <Text style={[{ fontSize: 19, color: colors.text, textAlign: 'center' }, FONTS.bold]}>
              {gateway === 'kredi_karti'
                ? (paymentPaid ? 'Ödemeniz Onaylandı!' : '3D Secure Ödeme Bekleniyor')
                : 'Rezervasyonunuz Alındı!'}
            </Text>
            <Text style={[{ fontSize: 13, color: colors.textMuted, textAlign: 'center', lineHeight: 19 }, FONTS.regular]}>
              {gateway === 'kredi_karti' && !paymentPaid
                ? 'Rezervasyon kaydınız oluşturuldu. İşlemi tamamlamak için aşağıdaki butondan 3D Secure kart ödemenizi yapınız.'
                : 'Talebiniz başarıyla kaydedildi. Ekibimiz en kısa sürede sizinle iletişime geçecektir.'}
            </Text>
            <OfflineQrCode value={`${BASE_URL}/rezervasyon/voucher?code=${encodeURIComponent(resultData.reservation_code)}`} size={112} />
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => Share.share({ message: `Düş Patikası Rezervasyon Kodum: ${resultData.reservation_code}` }).catch(() => {})}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 }}
            >
              <Text style={[{ fontSize: 12, color: colors.textMuted }, FONTS.medium]}>Rezervasyon Kodu:</Text>
              <Text style={[{ fontSize: 15, color: COLORS.primary }, FONTS.bold]}>#{resultData.reservation_code}</Text>
              <Ionicons name="copy-outline" size={15} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          {/* SIRADAKİ ADIMLAR (TIMELINE) */}
          <View style={[styles.formCard, SHADOWS.card, { gap: 12 }]}>
            <Text style={styles.blockTitle}>Sıradaki Adımlar</Text>
            <View style={{ gap: 12, borderLeftWidth: 2, borderLeftColor: colors.border, paddingLeft: 14, marginLeft: 5 }}>
              <View>
                <Text style={[{ fontSize: 13, color: '#15804E' }, FONTS.bold]}>1. Özet E-Postası Gönderildi</Text>
                <Text style={[{ fontSize: 12, color: colors.textMuted, marginTop: 2 }, FONTS.regular]}>
                  Rezervasyon detaylarınız {email} adresine iletildi.
                </Text>
              </View>
              <View>
                <Text style={[{ fontSize: 13, color: COLORS.primary }, FONTS.bold]}>
                  {gateway === 'beni_arayin'
                    ? '2. Müşteri Temsilcisi Araması'
                    : gateway === 'havale'
                    ? '2. Banka Havalesi / EFT'
                    : gateway === 'ofis'
                    ? '2. Acente Ofisinde Ödeme'
                    : '2. 3D Secure Ödeme Onayı'}
                </Text>
                <Text style={[{ fontSize: 12, color: colors.textMuted, marginTop: 2 }, FONTS.regular]}>
                  {gateway === 'beni_arayin'
                    ? `Ödeme işlemi için ${telefon} numarasından sizinle iletişime geçeceğiz.`
                    : gateway === 'havale'
                    ? `Açıklama kısmına ${resultData.reservation_code} kodunu yazarak ödemenizi yapabilirsiniz.`
                    : gateway === 'ofis'
                    ? 'Ofisimize gelerek nakit veya POS cihazı ile ödemenizi tamamlayabilirsiniz.'
                    : 'Aşağıdaki buton ile 3D Secure kredi kartı ödeme ekranına geçebilirsiniz.'}
                </Text>
              </View>
              <View>
                <Text style={[{ fontSize: 13, color: colors.text }, FONTS.bold]}>3. Rezervasyon Kesinleştirme</Text>
                <Text style={[{ fontSize: 12, color: colors.textMuted, marginTop: 2 }, FONTS.regular]}>
                  Ödeme sonrası tur belgeleriniz ve voucher'ınız hesabınıza tanımlanır.
                </Text>
              </View>
            </View>
          </View>

          {/* REZERVASYON ÖZETİ */}
          <View style={[styles.formCard, SHADOWS.card, { gap: 10 }]}>
            <Text style={styles.blockTitle}>Rezervasyon Özeti</Text>
            {[
              ['Tur', tour?.baslik || '-'],
              ['Tur Tarihi', activeDate?.baslangic_tarihi || tour?.selectedDate || '-'],
              activeHotel?.otel_adi ? ['Konaklama', activeHotel.otel_adi] : null,
              ['Kişi Sayısı', `${totalAdults} Yetişkin${totalChildren > 0 ? `, ${totalChildren} Çocuk` : ''}`],
              ['Ad Soyad', adsoyad],
              ['Telefon', telefon],
              ['E-Posta', email],
              ['Ödeme Yöntemi', payMethods.find((p) => p.key === gateway)?.label || gateway],
              kuponDiscount > 0 ? [`Kupon (${kuponKod.trim().toUpperCase()})`, `-${kuponDiscount.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ${tourPara}`] : null,
              pointsDiscount > 0 ? [`Düş Puan (${usedPointsCount})`, `-${pointsDiscount.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ${tourPara}`] : null,
              ['Toplam Tutar', `${finalTotal.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ${tourPara}`],
            ].filter(Boolean).map(([k, v]) => (
              <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                <Text style={[{ fontSize: 12.5, color: colors.textMuted }, FONTS.medium]}>{k}</Text>
                <Text style={[{ fontSize: 12.5, color: k === 'Toplam Tutar' ? COLORS.primary : k.startsWith('Kupon') || k.startsWith('Düş Puan') ? '#15804E' : '#141518', textAlign: 'right', flex: 1 }, FONTS.bold]}>{v}</Text>
              </View>
            ))}
            {tourPara !== 'TRY' ? (
              <Text style={[{ fontSize: 11.5, color: colors.textMuted, textAlign: 'right' }, FONTS.medium]}>
                ≈ {tryEquivalentTotal.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} TRY
              </Text>
            ) : null}
          </View>

          {/* KATILIMCI BİLGİLERİ */}
          {guests.length > 0 ? (
            <View style={[styles.formCard, SHADOWS.card, { gap: 8 }]}>
              <Text style={styles.blockTitle}>Katılımcı Bilgileri ({guests.length})</Text>
              {guests.map((g, gi) => (
                <View key={gi} style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 11, gap: 4 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <Text style={[{ fontSize: 13, color: colors.text, flex: 1 }, FONTS.bold]}>
                      {g.oda}. Oda · {`${g.ad || ''} ${g.soyad || ''}`.trim() || `${gi + 1}. Yolcu`}
                    </Text>
                    <View style={{ backgroundColor: '#EFF6FF', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                      <Text style={[{ fontSize: 10.5, color: '#1D4ED8' }, FONTS.bold]}>{g.tip || 'Yetişkin'}</Text>
                    </View>
                  </View>
                  <Text style={[{ fontSize: 11.5, color: colors.textMuted }, FONTS.regular]}>
                    {[
                      g.cinsiyet ? `Cinsiyet: ${g.cinsiyet}` : null,
                      g.dogum_tarihi ? `Doğum: ${g.dogum_tarihi}` : null,
                      g.tc ? `TC: ${g.tc}` : null,
                      g.binisyeri ? `Biniş: ${g.binisyeri}` : null,
                    ].filter(Boolean).join(' · ')}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {gateway === 'havale' && (resultData.bank_accounts?.length > 0 || bankAccounts.length > 0) ? (
            <View style={[styles.formCard, SHADOWS.card, { gap: 10 }]}>
              <Text style={styles.blockTitle}>Havale / EFT Banka Hesapları</Text>
              {(resultData.bank_accounts?.length > 0 ? resultData.bank_accounts : bankAccounts).map((b, bi) => (
                <View key={b.id || bi} style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12, gap: 4 }}>
                  <Text style={[{ fontSize: 13.5, color: colors.text }, FONTS.bold]}>{b.banka_adi}</Text>
                  <Text style={[{ fontSize: 12.5, color: colors.textMuted }, FONTS.medium]}>{b.hesap_sahibi}</Text>
                  <Text style={[{ fontSize: 12.5, color: COLORS.primary }, FONTS.bold]}>{b.iban}</Text>
                </View>
              ))}
            </View>
          ) : null}

          <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12, flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
            <Ionicons name="information-circle-outline" size={18} color={colors.textMuted} style={{ marginTop: 1 }} />
            <Text style={[{ fontSize: 12, color: colors.textMuted, flex: 1, lineHeight: 17 }, FONTS.regular]}>
              Havale / EFT veya temsilci ödemelerinde rezervasyon kodunuzu paylaşmanız onay sürecini hızlandıracaktır. Destek: 0 212 975 08 75
            </Text>
          </View>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
            <TouchableOpacity
              activeOpacity={0.85}
              style={{
                flex: 1,
                height: 44,
                borderRadius: 11,
                backgroundColor: colors.card,
                borderWidth: 1,
                borderColor: colors.border,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
              onPress={() => setVoucherOpen(true)}
            >
              <Ionicons name="document-text-outline" size={16} color={colors.text} />
              <Text style={[{ fontSize: 13.5, color: colors.text }, FONTS.bold]}>Voucher</Text>
            </TouchableOpacity>
            {user?.id ? (
              <TouchableOpacity
                activeOpacity={0.85}
                style={{
                  flex: 1.35,
                  height: 44,
                  borderRadius: 11,
                  backgroundColor: COLORS.primary,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
                onPress={() => onComplete && onComplete(resultData, 'account')}
              >
                <Text style={[{ fontSize: 13.5, color: '#FFFFFF' }, FONTS.bold]}>Rezervasyonlarım</Text>
                <Ionicons name="arrow-forward" size={15} color="#FFFFFF" />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                activeOpacity={0.85}
                style={{
                  flex: 1.35,
                  height: 44,
                  borderRadius: 11,
                  backgroundColor: COLORS.primary,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
                onPress={() => onComplete && onComplete(resultData, 'home')}
              >
                <Text style={[{ fontSize: 13.5, color: '#FFFFFF' }, FONTS.bold]}>Ana Sayfaya Dön</Text>
                <Ionicons name="arrow-forward" size={15} color="#FFFFFF" />
              </TouchableOpacity>
            )}
          </View>

          {user?.id ? (
            <TouchableOpacity
              style={{ alignItems: 'center', paddingVertical: 10 }}
              onPress={() => onComplete && onComplete(resultData, 'home')}
            >
              <Text style={[{ fontSize: 13, color: colors.textMuted }, FONTS.bold]}>Ana Sayfaya Dön</Text>
            </TouchableOpacity>
          ) : null}
        </ScrollView>
      ) : step === 1 ? (
        <>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
            <View style={[styles.tourBanner, SHADOWS.card]}>
              <View style={styles.tourIconBox}>
                <Ionicons name="globe-outline" size={20} color={COLORS.primary} />
              </View>
              <Text style={styles.tourBannerTitle} numberOfLines={2}>
                {tour?.baslik}
              </Text>
            </View>

            <View style={[styles.cardBlock, SHADOWS.card]}>
              <Text style={styles.blockTitle}>Tur Tarihi ve Katılacak Kişiler</Text>
              <View style={styles.innerBox}>
                <TouchableOpacity
                  style={styles.selectRow}
                  onPress={() => dates.length > 0 && setDateOpen(!dateOpen)}
                  activeOpacity={0.75}
                >
                  <View style={styles.selectRowLeft}>
                    <Ionicons name="calendar-outline" size={18} color={colors.textMuted} />
                    <Text style={styles.selectRowLabel}>Tur Tarihi</Text>
                    <Text style={styles.selectRowVal} numberOfLines={1}>
                      {activeDate?.baslangic_tarihi || tour?.selectedDate || 'Seçiniz'}
                    </Text>
                  </View>
                  {dates.length > 0 && (
                    <Ionicons
                      name={dateOpen ? 'chevron-down' : 'chevron-forward'}
                      size={18}
                      color={colors.textMuted}
                    />
                  )}
                </TouchableOpacity>

                {dateOpen && dates.length > 0 && (
                  <View style={styles.dropdownWrap}>
                    {dates.map((d, idx) => {
                      const active = idx === selectedDateIdx;
                      return (
                        <TouchableOpacity
                          key={d.id || idx}
                          style={[styles.dropdownItem, active && styles.dropdownItemActive]}
                          onPress={() => {
                            setSelectedDateIdx(idx);
                            setSelectedHotelIdx(0);
                            setDateOpen(false);
                          }}
                        >
                          <Text style={[styles.dropdownText, active && { color: COLORS.primary, fontWeight: '700' }]}>
                            {d.baslangic_tarihi}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}

                <View style={styles.divider} />

                <TouchableOpacity
                  style={styles.selectRow}
                  onPress={() => setGuestOpen(!guestOpen)}
                  activeOpacity={0.75}
                >
                  <View style={styles.selectRowLeft}>
                    <Ionicons name="people-outline" size={18} color={colors.textMuted} />
                    <Text style={styles.selectRowLabel}>Kişi Sayısı</Text>
                    <Text style={styles.selectRowVal}>
                      {totalAdults} Yetişkin{totalChildren > 0 ? `, ${totalChildren} Çocuk` : ''}
                    </Text>
                  </View>
                  <Ionicons
                    name={guestOpen ? 'chevron-down' : 'chevron-forward'}
                    size={18}
                    color={colors.textMuted}
                  />
                </TouchableOpacity>

                {guestOpen && (
                  <View style={styles.guestDropdown}>
                    {roomList.map((rm, rIdx) => (
                      <View key={rIdx} style={styles.roomBox}>
                        {!isDayTrip && (
                          <View style={styles.roomTopRow}>
                            <Text style={styles.roomTitle}>{rIdx + 1}. Oda</Text>
                            {roomList.length > 1 && (
                              <TouchableOpacity
                                onPress={() => setRoomList((p) => p.filter((_, i) => i !== rIdx))}
                              >
                                <Text style={styles.removeText}>Kaldır</Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        )}
                        <View style={styles.stepperRow}>
                          <Text style={styles.stepperLabel}>Yetişkin</Text>
                          <View style={styles.counterBtns}>
                            <TouchableOpacity style={styles.cBtn} onPress={() => updateRoom(rIdx, 'adults', -1, 1, 6)}>
                              <Ionicons name="remove" size={15} color={colors.text} />
                            </TouchableOpacity>
                            <Text style={styles.cVal}>{rm.adults}</Text>
                            <TouchableOpacity style={styles.cBtn} onPress={() => updateRoom(rIdx, 'adults', 1, 1, 6)}>
                              <Ionicons name="add" size={15} color={colors.text} />
                            </TouchableOpacity>
                          </View>
                        </View>
                        <View style={styles.stepperRow}>
                          <View>
                            <Text style={styles.stepperLabel}>Çocuk</Text>
                            <Text style={styles.stepperSub}>0 - 6 Yaş</Text>
                          </View>
                          <View style={styles.counterBtns}>
                            <TouchableOpacity style={styles.cBtn} onPress={() => updateRoom(rIdx, 'child06', -1, 0, 4)}>
                              <Ionicons name="remove" size={15} color={colors.text} />
                            </TouchableOpacity>
                            <Text style={styles.cVal}>{rm.child06}</Text>
                            <TouchableOpacity style={styles.cBtn} onPress={() => updateRoom(rIdx, 'child06', 1, 0, 4)}>
                              <Ionicons name="add" size={15} color={colors.text} />
                            </TouchableOpacity>
                          </View>
                        </View>
                        <View style={[styles.stepperRow, { borderBottomWidth: 0 }]}>
                          <View>
                            <Text style={styles.stepperLabel}>Çocuk</Text>
                            <Text style={styles.stepperSub}>7 - 12 Yaş</Text>
                          </View>
                          <View style={styles.counterBtns}>
                            <TouchableOpacity style={styles.cBtn} onPress={() => updateRoom(rIdx, 'child712', -1, 0, 4)}>
                              <Ionicons name="remove" size={15} color={colors.text} />
                            </TouchableOpacity>
                            <Text style={styles.cVal}>{rm.child712}</Text>
                            <TouchableOpacity style={styles.cBtn} onPress={() => updateRoom(rIdx, 'child712', 1, 0, 4)}>
                              <Ionicons name="add" size={15} color={colors.text} />
                            </TouchableOpacity>
                          </View>
                        </View>
                      </View>
                    ))}
                    {!isDayTrip && roomList.length < 5 && (
                      <TouchableOpacity
                        style={styles.addRoomBtn}
                        onPress={() => setRoomList((p) => [...p, { adults: 1, child06: 0, child712: 0 }])}
                      >
                        <Text style={styles.addRoomText}>+ Oda Ekle</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </View>
            </View>

            {hotels.length > 0 && (
              <View style={[styles.cardBlock, SHADOWS.card]}>
                <Text style={styles.blockTitle}>Otel ve Oda Seçimi</Text>
                <View style={{ gap: 8 }}>
                  {hotels.map((h, idx) => {
                    const active = idx === selectedHotelIdx;
                    return (
                      <TouchableOpacity
                        key={h.id || idx}
                        style={[styles.hotelOptionCard, active && styles.hotelOptionActive]}
                        onPress={() => setSelectedHotelIdx(idx)}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.hotelOptionName}>{h.otel_adi}</Text>
                        <View style={styles.hotelPricePill}>
                          <Text style={styles.hotelPriceText}>
                            {Number(h.kisi_basi || 0).toLocaleString('tr-TR', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}{' '}
                            {tour?.parabirim}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}
          </ScrollView>

          <View style={styles.bottomBar}>
            <View>
              <Text style={styles.bottomLabel}>Toplam</Text>
              <Text style={styles.bottomTotal}>
                {total.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
                {tour?.parabirim}
              </Text>
            </View>
            <TouchableOpacity style={styles.nextBtn} onPress={goToStep2}>
              <Text style={styles.nextBtnText}>İlerle →</Text>
            </TouchableOpacity>
          </View>
        </>
      ) : (
        <>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {/* Rezervasyon Özeti Kartı */}
          <View style={styles.summaryFlatCard}>
            <Text style={[{ fontSize: 15, color: colors.text, marginBottom: 12 }, FONTS.bold]}>Rezervasyon Özeti</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              {(tour?.resim_url || tour?.img_url || tour?.img || (Array.isArray(tour?.images) && tour.images[0])) ? (
                <Image
                  source={{ uri: tour?.resim_url || tour?.img_url || tour?.img || tour.images[0] }}
                  style={styles.summaryThumb}
                />
              ) : (
                <View style={[styles.summaryThumb, { backgroundColor: isDark ? 'rgba(225,29,72,0.14)' : '#FFF1F2', alignItems: 'center', justifyContent: 'center' }]}>
                  <Ionicons name="airplane-outline" size={22} color={COLORS.primary} />
                </View>
              )}
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[{ fontSize: 13.5, color: colors.text }, FONTS.bold]} numberOfLines={2}>
                  {tour?.baslik}
                </Text>
                <Text style={[{ fontSize: 11.5, color: colors.textMuted }, FONTS.medium]} numberOfLines={1}>
                  {[tour?.gunkonaklama, activeHotel?.otel_adi, tour?.ulasim].filter(Boolean).join(' • ') || `${guests.length} Kişi`}
                </Text>
              </View>
            </View>

            <View style={{ gap: 8, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Tur Tarihi</Text>
                <Text style={styles.kvVal}>{activeDate?.baslangic_tarihi || tour?.selectedDate || '-'}</Text>
              </View>
              {activeHotel?.otel_adi ? (
                <View style={styles.kvRow}>
                  <Text style={styles.kvLabel}>Konaklama</Text>
                  <Text style={styles.kvVal}>{activeHotel.otel_adi}</Text>
                </View>
              ) : null}
              {tour?.ulasim ? (
                <View style={styles.kvRow}>
                  <Text style={styles.kvLabel}>Ulaşım</Text>
                  <Text style={styles.kvVal}>{tour.ulasim}</Text>
                </View>
              ) : null}
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>{roomList.length}. Oda</Text>
                <Text style={styles.kvVal}>
                  {totalAdults} Yetişkin{totalChildren > 0 ? `, ${totalChildren} Çocuk` : ''}
                </Text>
              </View>
              {(kuponDiscount > 0 || pointsDiscount > 0) ? (
                <View style={styles.kvRow}>
                  <Text style={styles.kvLabel}>İndirim</Text>
                  <Text style={[styles.kvVal, { color: '#15804E' }]}>
                    -{(kuponDiscount + pointsDiscount).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {tour?.parabirim}
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={{ paddingTop: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={[{ fontSize: 14.5, color: colors.text }, FONTS.bold]}>Toplam Tutar</Text>
                <Text style={[{ fontSize: 17, color: colors.text }, FONTS.bold]}>
                  {finalTotal.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {tourPara}
                </Text>
              </View>
              {tourPara !== 'TRY' ? (
                <Text style={[{ fontSize: 11.5, color: colors.textMuted, textAlign: 'right', marginTop: 3 }, FONTS.medium]}>
                  ≈ {tryEquivalentTotal.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TRY (1 {tourPara} = {curRate.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL)
                </Text>
              ) : null}
            </View>
          </View>

          <TouchableOpacity
            onPress={fillTestReservation}
            activeOpacity={0.8}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              backgroundColor: '#EFF6FF',
              borderWidth: 1,
              borderColor: '#BFDBFE',
              borderRadius: 12,
              paddingVertical: 10,
              paddingHorizontal: 14,
            }}
          >
            <Ionicons name="flash-outline" size={16} color="#1D4ED8" />
            <Text style={[{ fontSize: 13, color: '#1D4ED8' }, FONTS.bold]}>
              Hızlı Test Doldur ({roomList.length} Oda · {guests.length} Kişi)
            </Text>
          </TouchableOpacity>

          {/* AKORDEON 1: İLETİŞİM BİLGİLERİ */}
          <View style={styles.accCard}>
            <TouchableOpacity
              style={styles.accHeader}
              activeOpacity={0.75}
              onPress={() => setOpenSection(openSection === 'contact' ? '' : 'contact')}
            >
              <View style={styles.accIconBox}>
                <Ionicons name="person-outline" size={18} color={COLORS.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.accTitle}>İletişim Bilgileri</Text>
                <Text style={styles.accSub} numberOfLines={1}>
                  {adsoyad ? `${adsoyad} · ${telefon || email}` : 'Ad soyad, telefon ve adres'}
                </Text>
              </View>
              <Ionicons name={openSection === 'contact' ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
            </TouchableOpacity>

            {openSection === 'contact' && (
              <View style={styles.accBody}>
                <View style={styles.pillInputWrap}>
                  <Ionicons name="person-outline" size={17} color={colors.textMuted} />
                  <TextInput style={styles.pillInput} value={adsoyad} onChangeText={setAdsoyad} placeholder="Ad Soyad *" placeholderTextColor={colors.textMuted} />
                </View>
                <View style={styles.pillInputWrap}>
                  <Ionicons name="call-outline" size={17} color={colors.textMuted} />
                  <TextInput style={styles.pillInput} value={telefon} onChangeText={setTelefon} placeholder="Telefon Numarası *" placeholderTextColor={colors.textMuted} keyboardType="phone-pad" />
                </View>
                <View style={styles.pillInputWrap}>
                  <Ionicons name="mail-outline" size={17} color={colors.textMuted} />
                  <TextInput style={styles.pillInput} value={email} onChangeText={setEmail} placeholder="E-Posta Adresi *" placeholderTextColor={colors.textMuted} keyboardType="email-address" autoCapitalize="none" />
                </View>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={[styles.pillInputWrap, { flex: 1 }]}>
                    <Ionicons name="globe-outline" size={17} color={colors.textMuted} />
                    <TextInput style={styles.pillInput} value={ulke} onChangeText={setUlke} placeholder="Ülke *" placeholderTextColor={colors.textMuted} />
                  </View>
                  <View style={[styles.pillInputWrap, { flex: 1 }]}>
                    <Ionicons name="location-outline" size={17} color={colors.textMuted} />
                    <TextInput style={styles.pillInput} value={sehir} onChangeText={setSehir} placeholder="Şehir *" placeholderTextColor={colors.textMuted} />
                  </View>
                </View>
                <View style={styles.pillInputWrap}>
                  <Ionicons name="home-outline" size={17} color={colors.textMuted} />
                  <TextInput style={styles.pillInput} value={adres} onChangeText={setAdres} placeholder="Açık Adres" placeholderTextColor={colors.textMuted} />
                </View>

                <TouchableOpacity
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}
                  activeOpacity={0.8}
                  onPress={() => setFaturaFarkli(!faturaFarkli)}
                >
                  <Ionicons
                    name={faturaFarkli ? 'checkbox' : 'square-outline'}
                    size={20}
                    color={faturaFarkli ? COLORS.primary : '#64748B'}
                  />
                  <Text style={[{ fontSize: 13, color: '#334155' }, FONTS.semibold]}>
                    Fatura bilgilerim yukarıdaki bilgilerden farklı
                  </Text>
                </TouchableOpacity>

                {faturaFarkli ? (
                  <View style={{ gap: 10, padding: 12, backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border }}>
                    <View style={styles.pillInputWrap}>
                      <Ionicons name="briefcase-outline" size={17} color={colors.textMuted} />
                      <TextInput style={styles.pillInput} value={faturaUnvan} onChangeText={setFaturaUnvan} placeholder="Firma / Kişi Ünvanı *" placeholderTextColor={colors.textMuted} />
                    </View>
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      <View style={[styles.pillInputWrap, { flex: 1 }]}>
                        <Ionicons name="business-outline" size={17} color={colors.textMuted} />
                        <TextInput style={styles.pillInput} value={faturaVd} onChangeText={setFaturaVd} placeholder="Vergi Dairesi *" placeholderTextColor={colors.textMuted} />
                      </View>
                      <View style={[styles.pillInputWrap, { flex: 1 }]}>
                        <Ionicons name="document-text-outline" size={17} color={colors.textMuted} />
                        <TextInput style={styles.pillInput} value={faturaVno} onChangeText={setFaturaVno} placeholder="Vergi / TC No *" placeholderTextColor={colors.textMuted} keyboardType="number-pad" />
                      </View>
                    </View>
                    <View style={styles.pillInputWrap}>
                      <Ionicons name="location-outline" size={17} color={colors.textMuted} />
                      <TextInput style={styles.pillInput} value={faturaAdres} onChangeText={setFaturaAdres} placeholder="Fatura Açık Adresi *" placeholderTextColor={colors.textMuted} />
                    </View>
                  </View>
                ) : null}

                <View style={[styles.pillInputWrap, { height: 76, alignItems: 'flex-start', paddingTop: 10 }]}>
                  <Ionicons name="chatbox-ellipses-outline" size={17} color={colors.textMuted} style={{ marginTop: 2 }} />
                  <TextInput style={[styles.pillInput, { height: 58, textAlignVertical: 'top' }]} value={notlar} onChangeText={setNotlar} placeholder="Özel notlarınız..." placeholderTextColor={colors.textMuted} multiline />
                </View>
                <TouchableOpacity style={styles.accNextLink} onPress={() => setOpenSection('guests')}>
                  <Text style={styles.accNextText}>Yolcu Bilgilerine Geç →</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* AKORDEON 2: YOLCU BİLGİLERİ */}
          <View style={styles.accCard}>
            <TouchableOpacity
              style={styles.accHeader}
              activeOpacity={0.75}
              onPress={() => setOpenSection(openSection === 'guests' ? '' : 'guests')}
            >
              <View style={styles.accIconBox}>
                <Ionicons name="people-outline" size={18} color={COLORS.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.accTitle}>Yolcu Bilgileri ({guests.length} Kişi)</Text>
                <Text style={styles.accSub}>Katılımcı kimlik, doğum ve biniş bilgileri</Text>
              </View>
              <Ionicons name={openSection === 'guests' ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
            </TouchableOpacity>

            {openSection === 'guests' && (
              <View style={styles.accBody}>
                {guests.map((g, gIdx) => {
                  const isOpen = openGuestIdx === gIdx;
                  const gName = `${g.ad || ''} ${g.soyad || ''}`.trim();
                  return (
                    <View key={gIdx} style={styles.guestAccItem}>
                      <TouchableOpacity
                        style={styles.guestAccHead}
                        onPress={() => setOpenGuestIdx(isOpen ? -1 : gIdx)}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={[{ fontSize: 13.5, color: colors.text }, FONTS.bold]}>
                            {gIdx + 1}. Yolcu {gName ? `— ${gName}` : ''}
                          </Text>
                          <Text style={[{ fontSize: 11.5, color: colors.textMuted }, FONTS.medium]}>
                            {g.oda}. Oda · {g.tip}
                          </Text>
                        </View>
                        <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
                      </TouchableOpacity>

                      {isOpen && (
                        <View style={{ gap: 10, paddingTop: 8 }}>
                          <View style={{ flexDirection: 'row', gap: 10 }}>
                            <View style={[styles.pillInputWrap, { flex: 1 }]}>
                              <TextInput style={styles.pillInput} value={g.ad} onChangeText={(v) => updateGuest(gIdx, 'ad', v)} placeholder="Ad *" placeholderTextColor={colors.textMuted} />
                            </View>
                            <View style={[styles.pillInputWrap, { flex: 1 }]}>
                              <TextInput style={styles.pillInput} value={g.soyad} onChangeText={(v) => updateGuest(gIdx, 'soyad', v)} placeholder="Soyad *" placeholderTextColor={colors.textMuted} />
                            </View>
                          </View>
                          <View style={styles.pillInputWrap}>
                            <Ionicons name="card-outline" size={17} color={colors.textMuted} />
                            <TextInput style={styles.pillInput} value={g.tc || ''} onChangeText={(v) => updateGuest(gIdx, 'tc', v.replace(/\D/g, '').slice(0, 11))} placeholder="T.C. Kimlik No (11 hane)" placeholderTextColor={colors.textMuted} keyboardType="number-pad" maxLength={11} />
                          </View>
                          <View style={{ flexDirection: 'row', gap: 10 }}>
                            <View style={[styles.pillInputWrap, { flex: 1 }]}>
                              <Ionicons name="call-outline" size={17} color={colors.textMuted} />
                              <TextInput style={styles.pillInput} value={g.telefon} onChangeText={(v) => updateGuest(gIdx, 'telefon', v)} placeholder="Telefon" placeholderTextColor={colors.textMuted} keyboardType="phone-pad" />
                            </View>
                            <View style={[styles.pillInputWrap, { flex: 1 }]}>
                              <Ionicons name="calendar-outline" size={17} color={colors.textMuted} />
                              <TextInput style={styles.pillInput} value={g.dogum_tarihi} onChangeText={(v) => updateGuest(gIdx, 'dogum_tarihi', v)} placeholder="GG.AA.YYYY" placeholderTextColor={colors.textMuted} />
                            </View>
                          </View>
                          <View style={{ flexDirection: 'row', gap: 10 }}>
                            <TouchableOpacity
                              style={[styles.pillInputWrap, { flex: 1, justifyContent: 'space-between' }]}
                              onPress={() => setSelectModal({ gIdx, field: 'cinsiyet', title: 'Cinsiyet Seçiniz', options: ['Erkek', 'Kadın'] })}
                            >
                              <Text style={[{ fontSize: 13.5, color: colors.text }, FONTS.medium]}>{g.cinsiyet || 'Cinsiyet'}</Text>
                              <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[styles.pillInputWrap, { flex: 1, justifyContent: 'space-between' }]}
                              onPress={() => setSelectModal({ gIdx, field: 'binisyeri', title: 'Biniş Yeri Seçiniz', options: boardingOptions })}
                            >
                              <Text style={[{ fontSize: 13.5, color: colors.text }, FONTS.medium]}>{g.binisyeri || 'Biniş Yeri'}</Text>
                              <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
                            </TouchableOpacity>
                          </View>
                        </View>
                      )}
                    </View>
                  );
                })}
                <TouchableOpacity style={styles.accNextLink} onPress={() => setOpenSection('payment')}>
                  <Text style={styles.accNextText}>Ödeme Bilgileri Adımına Geç →</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* AKORDEON 3: DÜŞ PUAN, PROMOSYON KODU & ÖDEME YÖNTEMİ */}
          <View style={styles.accCard}>
            <TouchableOpacity
              style={styles.accHeader}
              activeOpacity={0.75}
              onPress={() => setOpenSection(openSection === 'payment' ? '' : 'payment')}
            >
              <View style={styles.accIconBox}>
                <Ionicons name="card-outline" size={18} color={COLORS.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.accTitle}>Ödeme Bilgileri</Text>
                <Text style={styles.accSub}>
                  {payMethods.find((p) => p.key === gateway)?.label || 'Ödeme yöntemi seçiniz'}
                </Text>
              </View>
              <Ionicons name={openSection === 'payment' ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
            </TouchableOpacity>

            {openSection === 'payment' && (
              <View style={styles.accBody}>
                {user?.token && availablePoints > 0 ? (
                  <View style={styles.pointsCard}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[{ fontSize: 13.5, color: colors.text }, FONTS.bold]}>Düş Puan Kullan</Text>
                      <Text style={[{ fontSize: 12, color: colors.textMuted }, FONTS.medium]}>
                        Mevcut: {availablePoints} Puan (-{Math.min(Math.max(0, total - kuponDiscount), pointsValueInTourCur).toFixed(2)} {tourPara})
                      </Text>
                    </View>
                    <Switch
                      value={usePoints}
                      onValueChange={setUsePoints}
                      trackColor={{ false: '#CBD5E1', true: '#FCA5A5' }}
                      thumbColor={usePoints ? COLORS.primary : '#FFFFFF'}
                    />
                  </View>
                ) : null}

                {user?.id ? (
                  <>
                    <View style={styles.promoRow}>
                      <TextInput
                        style={styles.promoInput}
                        value={kuponKod}
                        onChangeText={setKuponKod}
                        placeholder="Promosyon Kodu"
                        placeholderTextColor={colors.textMuted}
                        autoCapitalize="characters"
                      />
                      <TouchableOpacity style={styles.promoBtn} onPress={handleCheckCoupon}>
                        <Text style={[{ color: '#FFFFFF', fontSize: 13 }, FONTS.bold]}>Uygula</Text>
                      </TouchableOpacity>
                    </View>
                    {kuponMsg ? (
                      <Text style={[{ fontSize: 12.5, color: kuponDiscount > 0 ? '#15804E' : COLORS.primary }, FONTS.semibold]}>
                        {kuponMsg}
                      </Text>
                    ) : null}
                  </>
                ) : null}

                <Text style={[{ fontSize: 14, color: colors.text, marginTop: 4 }, FONTS.bold]}>Ödeme Yöntemi</Text>
                <View style={styles.payGroup}>
                  {payMethods.map((g, idx) => {
                    const active = gateway === g.key;
                    const iconName =
                      g.key === 'kredi_karti'
                        ? 'card-outline'
                        : g.key === 'beni_arayin'
                        ? 'call-outline'
                        : g.key === 'havale'
                        ? 'business-outline'
                        : 'storefront-outline';
                    return (
                      <View key={g.key} style={[styles.payGroupItem, idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
                        <TouchableOpacity
                          style={styles.payGroupHead}
                          activeOpacity={0.75}
                          onPress={() => setGateway(g.key)}
                        >
                          <Ionicons
                            name={active ? 'radio-button-on' : 'radio-button-off'}
                            size={19}
                            color={active ? '#0284C7' : '#94A3B8'}
                          />
                          <Ionicons name={iconName} size={17} color={colors.textMuted} />
                          <Text style={[{ flex: 1, fontSize: 13.5, color: colors.text }, active ? FONTS.bold : FONTS.medium]}>
                            {g.label}
                          </Text>
                          {g.key === 'kredi_karti' ? (
                            <View style={{ flexDirection: 'row', gap: 4 }}>
                              <View style={styles.cardBadge}>
                                <Text style={[{ fontSize: 9.5, color: '#1A1F71' }, FONTS.bold]}>VISA</Text>
                              </View>
                              <View style={styles.cardBadge}>
                                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                  <View style={{ width: 9, height: 9, borderRadius: 4.5, backgroundColor: '#EB001B' }} />
                                  <View style={{ width: 9, height: 9, borderRadius: 4.5, backgroundColor: '#F79E1B', marginLeft: -4 }} />
                                </View>
                              </View>
                            </View>
                          ) : null}
                        </TouchableOpacity>

                        {active && g.desc ? (
                          <Text style={[{ fontSize: 12, color: colors.textMuted, marginTop: 6, marginLeft: 28, lineHeight: 17 }, FONTS.regular]}>
                            {g.desc}
                          </Text>
                        ) : null}

                        {active && g.key === 'kredi_karti' ? (
                          <View style={{ marginTop: 10, marginLeft: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12, gap: 10 }}>
                            {(vbTestMode || garTestMode) ? (
                              <View style={{ backgroundColor: isDark ? 'rgba(245,158,11,0.14)' : '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', borderRadius: 10, padding: 10, gap: 6 }}>
                                <Text style={[{ fontSize: 11.5, color: '#92400E' }, FONTS.bold]}>
                                  Test Modu Aktif — Hızlı Test Kartı Doldur
                                </Text>
                                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                                  {vbTestMode ? (
                                    <TouchableOpacity
                                      onPress={() => {
                                        const c = serverTestCards?.vakifbank || {};
                                        fillTestCard(
                                          c.pan || '5521010140829928',
                                          c.name || 'Test Gezgin',
                                          c.month || '12',
                                          c.year || '29',
                                          c.cvv || '961'
                                        );
                                      }}
                                      style={{ backgroundColor: '#FEF3C7', borderWidth: 1, borderColor: '#F59E0B', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 }}
                                    >
                                      <Text style={[{ fontSize: 11.5, color: '#78350F' }, FONTS.bold]}>
                                        {serverTestCards?.vakifbank?.label || 'VakıfBank (World)'}
                                      </Text>
                                    </TouchableOpacity>
                                  ) : null}
                                  {garTestMode ? (
                                    <TouchableOpacity
                                      onPress={() => fillTestCard('5549600732695519', 'Test Gezgin', '04', '30', '244')}
                                      style={{ backgroundColor: '#DCFCE7', borderWidth: 1, borderColor: '#22C55E', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 }}
                                    >
                                      <Text style={[{ fontSize: 11.5, color: '#14532D' }, FONTS.bold]}>Garanti BBVA (Bonus)</Text>
                                    </TouchableOpacity>
                                  ) : null}
                                </View>
                                <Text style={[{ fontSize: 11, color: '#78350F' }, FONTS.regular]}>
                                  3D SMS Şifresi — VakıfBank: 123456 • Garanti: 147852
                                </Text>
                              </View>
                            ) : null}

                            <View style={{ gap: 4 }}>
                              <Text style={[{ fontSize: 12, color: '#334155' }, FONTS.bold]}>Kart Sahibinin Adı Soyadı *</Text>
                              <TextInput
                                style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, height: 42, fontSize: 13.5, color: colors.text }}
                                value={cardName}
                                onChangeText={setCardName}
                                placeholder="Kartın ön yüzündeki ad soyad"
                                placeholderTextColor={colors.textMuted}
                                autoCapitalize="words"
                              />
                            </View>

                            <View style={{ gap: 4 }}>
                              <Text style={[{ fontSize: 12, color: '#334155' }, FONTS.bold]}>Kart Numarası *</Text>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, height: 42 }}>
                                <Ionicons name="card-outline" size={17} color={colors.textMuted} />
                                <TextInput
                                  style={{ flex: 1, fontSize: 14, color: colors.text }}
                                  value={cardNumber}
                                  onChangeText={handleCardNumberChange}
                                  placeholder="0000 0000 0000 0000"
                                  placeholderTextColor={colors.textMuted}
                                  keyboardType="number-pad"
                                  maxLength={19}
                                />
                                {binLoading ? <ActivityIndicator size="small" color={COLORS.primary} /> : null}
                              </View>
                              {binInfo ? (
                                <Text style={[{ fontSize: 11.5, color: '#0369A1', marginTop: 2 }, FONTS.bold]}>
                                  {[binInfo.card_association, binInfo.card_family, binInfo.pos_label].filter(Boolean).join(' • ')}
                                </Text>
                              ) : null}
                            </View>

                            <View style={{ flexDirection: 'row', gap: 8 }}>
                              <View style={{ flex: 1, gap: 4 }}>
                                <Text style={[{ fontSize: 12, color: '#334155' }, FONTS.bold]}>Ay *</Text>
                                <TextInput
                                  style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 10, height: 42, fontSize: 13.5, color: colors.text, textAlign: 'center' }}
                                  value={cardExpMonth}
                                  onChangeText={(t) => setCardExpMonth(t.replace(/\D/g, '').slice(0, 2))}
                                  placeholder="12"
                                  placeholderTextColor={colors.textMuted}
                                  keyboardType="number-pad"
                                  maxLength={2}
                                />
                              </View>
                              <View style={{ flex: 1, gap: 4 }}>
                                <Text style={[{ fontSize: 12, color: '#334155' }, FONTS.bold]}>Yıl *</Text>
                                <TextInput
                                  style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 10, height: 42, fontSize: 13.5, color: colors.text, textAlign: 'center' }}
                                  value={cardExpYear}
                                  onChangeText={(t) => setCardExpYear(t.replace(/\D/g, '').slice(0, 2))}
                                  placeholder="28"
                                  placeholderTextColor={colors.textMuted}
                                  keyboardType="number-pad"
                                  maxLength={2}
                                />
                              </View>
                              <View style={{ flex: 1.2, gap: 4 }}>
                                <Text style={[{ fontSize: 12, color: '#334155' }, FONTS.bold]}>CVV *</Text>
                                <TextInput
                                  style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 10, height: 42, fontSize: 13.5, color: colors.text, textAlign: 'center' }}
                                  value={cardCvv}
                                  onChangeText={(t) => setCardCvv(t.replace(/\D/g, '').slice(0, 4))}
                                  placeholder="***"
                                  placeholderTextColor={colors.textMuted}
                                  keyboardType="number-pad"
                                  secureTextEntry
                                  maxLength={4}
                                />
                              </View>
                            </View>

                            <View style={{ gap: 6 }}>
                              <Text style={[{ fontSize: 12, color: '#334155' }, FONTS.bold]}>Taksit Seçenekleri</Text>
                              {Array.isArray(binInfo?.options) && binInfo.options.length > 0 ? (
                                binInfo.options.map((opt) => {
                                  const isSel = selectedInstallment === opt.taksit;
                                  return (
                                    <TouchableOpacity
                                      key={opt.taksit}
                                      onPress={() => setSelectedInstallment(opt.taksit)}
                                      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5, paddingHorizontal: 8, backgroundColor: isSel ? '#FFF1F2' : '#FFFFFF', borderWidth: 1, borderColor: isSel ? '#FDA4AF' : '#E2E8F0', borderRadius: 8 }}
                                    >
                                      <Ionicons
                                        name={isSel ? 'radio-button-on' : 'radio-button-off'}
                                        size={16}
                                        color={isSel ? COLORS.primary : '#94A3B8'}
                                      />
                                      <Text style={[{ flex: 1, fontSize: 12, color: colors.text }, isSel ? FONTS.bold : FONTS.medium]}>
                                        {opt.taksit === 1
                                          ? `${opt.label} — ${Number(opt.toplam).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} TRY`
                                          : `${opt.label} — ${opt.taksit} x ${Number(opt.aylik).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} TRY`}
                                      </Text>
                                    </TouchableOpacity>
                                  );
                                })
                              ) : (
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, paddingHorizontal: 8, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 8 }}>
                                  <Ionicons name="radio-button-on" size={16} color={COLORS.primary} />
                                  <Text style={[{ flex: 1, fontSize: 12, color: colors.text }, FONTS.bold]}>
                                    Peşin (Tek Çekim) — {tryEquivalentTotal.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} TRY
                                  </Text>
                                </View>
                              )}
                            </View>

                            <Text style={[{ fontSize: 11, color: colors.textMuted, lineHeight: 15 }, FONTS.regular]}>
                              Güvenli Ödeme Yap dediğinizde kartınız ödenmeden rezervasyon kaydedilmez; 3D Secure onayı sonrası rezervasyonunuz tamamlanır.
                            </Text>
                          </View>
                        ) : null}

                        {active && g.key === 'havale' && bankAccounts.length > 0 ? (
                          <View style={{ gap: 8, marginTop: 10, marginLeft: 28 }}>
                            {bankAccounts.map((b, bi) => (
                              <View key={b.id || bi} style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10, gap: 2 }}>
                                <Text style={[{ fontSize: 12.5, color: colors.text }, FONTS.bold]}>{b.banka_adi}</Text>
                                {b.hesap_sahibi ? (
                                  <Text style={[{ fontSize: 11.5, color: colors.textMuted }, FONTS.medium]}>{b.hesap_sahibi}</Text>
                                ) : null}
                                {b.iban ? (
                                  <Text style={[{ fontSize: 11.5, color: COLORS.primary }, FONTS.bold]}>{b.iban}</Text>
                                ) : null}
                              </View>
                            ))}
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </View>

                <TouchableOpacity
                  style={styles.kvkkRow}
                  onPress={() => {
                    if (!turAccepted) {
                      setContractType('tur');
                      setContractScrolledToEnd(false);
                      setKvkkModalOpen(true);
                    } else if (!kvkkDocAccepted) {
                      setContractType('kvkk');
                      setContractScrolledToEnd(false);
                      setKvkkModalOpen(true);
                    } else {
                      setKvkkAccepted(!kvkkAccepted);
                    }
                  }}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={kvkkAccepted ? 'checkbox' : 'square-outline'}
                    size={22}
                    color={kvkkAccepted ? COLORS.primary : (turAccepted && kvkkDocAccepted ? COLORS.textMuted : '#CBD5E1')}
                  />
                  <Text style={styles.kvkkText}>
                    <Text
                      style={[styles.kvkkLink, turAccepted && { color: '#15804E' }]}
                      onPress={() => {
                        setContractType('tur');
                        setContractScrolledToEnd(false);
                        setKvkkModalOpen(true);
                      }}
                    >
                      Rezervasyon ve Tur Satış Sözleşmesi{turAccepted ? ' ✓' : ''}
                    </Text>{' '}
                    ile{' '}
                    <Text
                      style={[styles.kvkkLink, kvkkDocAccepted && { color: '#15804E' }]}
                      onPress={() => {
                        setContractType('kvkk');
                        setContractScrolledToEnd(false);
                        setKvkkModalOpen(true);
                      }}
                    >
                      Kişisel Verilerin Korunması{kvkkDocAccepted ? ' ✓' : ''}
                    </Text>
                    'nı okudum / onaylıyorum.
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.ctaRedBtn, submitting && { opacity: 0.75 }]}
                  onPress={handleSubmit}
                  disabled={submitting}
                >
                  {submitting ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <ActivityIndicator size="small" color="#FFFFFF" />
                      <Text style={[{ color: '#FFFFFF', fontSize: 14.5 }, FONTS.bold]}>Lütfen bekleyiniz...</Text>
                    </View>
                  ) : (
                    <Text style={[{ color: '#FFFFFF', fontSize: 15 }, FONTS.bold]}>Rezervasyon Yap ↗</Text>
                  )}
                </TouchableOpacity>
                <View style={styles.sslFoot}>
                  <Ionicons name="lock-closed-outline" size={13} color="#94A3B8" />
                  <Text style={[{ fontSize: 11.5, color: '#94A3B8' }, FONTS.medium]}>256-bit SSL Güvenli Ödeme</Text>
                </View>
              </View>
            )}
          </View>

          {formError ? (
            <View style={{ backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 12, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="alert-circle-outline" size={18} color="#DC2626" />
              <Text style={[{ flex: 1, fontSize: 12.5, color: '#991B1B' }, FONTS.semibold]}>{formError}</Text>
            </View>
          ) : null}

          <Modal visible={kvkkModalOpen} transparent animationType="slide" onRequestClose={() => setKvkkModalOpen(false)}>
            <View style={styles.modalOverlay}>
              <View style={styles.modalCard}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                  <Text style={[styles.blockTitle, { flex: 1 }]}>
                    {contractType === 'tur' ? 'Rezervasyon ve Tur Satış Sözleşmesi' : 'Kişisel Verilerin Korunması'}
                  </Text>
                  <TouchableOpacity onPress={() => setKvkkModalOpen(false)} style={{ padding: 4 }}>
                    <Ionicons name="close" size={22} color={colors.textMuted} />
                  </TouchableOpacity>
                </View>
                <ScrollView
                  ref={contractScrollRef}
                  style={{ maxHeight: 360 }}
                  scrollEventThrottle={16}
                  onContentSizeChange={(_w, h) => {
                    if (h > 0 && h <= 360) setContractScrolledToEnd(true);
                  }}
                  onScroll={({ nativeEvent }) => {
                    const { layoutMeasurement, contentOffset, contentSize } = nativeEvent;
                    if (layoutMeasurement.height + contentOffset.y >= contentSize.height - 24) {
                      setContractScrolledToEnd(true);
                    }
                  }}
                >
                  <Text style={{ fontSize: 13, color: colors.text, lineHeight: 20 }}>
                    {contractType === 'tur'
                      ? (contractsData.paket_tur || 'Paket Tur ve Rezervasyon Satış Sözleşmesi koşulları geçerlidir.')
                      : (contractsData.kvkk || '6698 sayılı Kişisel Verilerin Korunması Kanunu kapsamında aydınlatma metni geçerlidir.')}
                  </Text>
                </ScrollView>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', marginTop: 10 }}>
                  <TouchableOpacity
                    disabled={!contractScrolledToEnd}
                    style={{
                      backgroundColor: COLORS.primary,
                      borderRadius: 10,
                      height: 36,
                      paddingHorizontal: 14,
                      justifyContent: 'center',
                      alignItems: 'center',
                      opacity: contractScrolledToEnd ? 1 : 0.45,
                    }}
                    onPress={() => {
                      if (contractType === 'tur') {
                        setTurAccepted(true);
                        if (!kvkkDocAccepted) {
                          setContractScrolledToEnd(false);
                          setContractType('kvkk');
                          contractScrollRef.current?.scrollTo({ y: 0, animated: false });
                          return;
                        }
                        setKvkkAccepted(true);
                        setKvkkModalOpen(false);
                      } else {
                        setKvkkDocAccepted(true);
                        if (!turAccepted) {
                          setContractScrolledToEnd(false);
                          setContractType('tur');
                          contractScrollRef.current?.scrollTo({ y: 0, animated: false });
                          return;
                        }
                        setKvkkAccepted(true);
                        setKvkkModalOpen(false);
                      }
                    }}
                  >
                    <Text style={[{ color: '#FFFFFF', fontSize: 12 }, FONTS.bold]}>
                      Okudum, Anlıyorum ve Kabul Ediyorum
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>

          <Modal visible={Boolean(selectModal)} transparent animationType="fade" onRequestClose={() => setSelectModal(null)}>
            <TouchableOpacity
              style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)', justifyContent: 'flex-end' }}
              activeOpacity={1}
              onPress={() => setSelectModal(null)}
            >
              <View style={{ backgroundColor: colors.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 28 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                  <Text style={[{ fontSize: 16, color: colors.text }, FONTS.bold]}>{selectModal?.title || 'Seçiniz'}</Text>
                  <TouchableOpacity onPress={() => setSelectModal(null)}>
                    <Ionicons name="close" size={22} color={colors.text} />
                  </TouchableOpacity>
                </View>
                {(selectModal?.options || []).map((opt, idx) => {
                  const curVal = selectModal ? guests[selectModal.gIdx]?.[selectModal.field] : '';
                  const sel = curVal === opt;
                  return (
                    <TouchableOpacity
                      key={opt}
                      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, borderTopWidth: idx > 0 ? 1 : 0, borderTopColor: colors.border }}
                      onPress={() => {
                        if (selectModal) updateGuest(selectModal.gIdx, selectModal.field, opt);
                        setSelectModal(null);
                      }}
                    >
                      <Text style={[{ fontSize: 14.5, color: sel ? COLORS.primary : '#141518' }, sel ? FONTS.bold : FONTS.medium]}>{opt}</Text>
                      {sel ? <Ionicons name="checkmark" size={18} color={COLORS.primary} /> : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </TouchableOpacity>
          </Modal>
        </ScrollView>
        <View style={styles.bottomBar}>
          <View>
            <Text style={[{ fontSize: 11.5, color: colors.textMuted }, FONTS.medium]}>Ödenecek Tutar</Text>
            <Text style={[{ fontSize: 17, color: COLORS.primary }, FONTS.bold]}>
              {finalTotal.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {tour?.parabirim}
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.nextBtn, submitting && { opacity: 0.75 }]}
            onPress={handleSubmit}
            disabled={submitting}
          >
            {submitting ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ActivityIndicator size="small" color="#FFFFFF" />
                <Text style={styles.nextBtnText}>Lütfen bekleyiniz...</Text>
              </View>
            ) : (
              <Text style={styles.nextBtnText}>
                {gateway === 'kredi_karti' ? 'Güvenli Ödeme Yap →' : 'Rezervasyonu Tamamla →'}
              </Text>
            )}
          </TouchableOpacity>
        </View>
        </>
      )}

      <Modal
        visible={threeDState.visible}
        animationType="slide"
        onRequestClose={() => {
          const tok = threeDState.token;
          setThreeDState({ visible: false, url: '', token: '' });
          if (tok) {
            fetch(`${BASE_URL}/api/reservation/payment-status?token=${encodeURIComponent(tok)}`)
              .then((r) => r.json())
              .then((stRes) => {
                if (stRes?.ok && Number(stRes.durum) === 1 && stRes.reservation_code) {
                  setPaymentPaid(true);
                  setResultData({ ok: true, reservation_code: stRes.reservation_code, payment_gateway: 'kredi_karti', voucher: stRes.voucher || null });
                  setStep(3);
                } else {
                  const msg = stRes?.hata_mesaji || '3D Secure ödeme işlemi tamamlanmadan kapatıldı.';
                  setFormError(msg);
                  Alert.alert('Ödeme Tamamlanamadı', msg);
                }
              })
              .catch(() => {});
          }
        }}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="shield-checkmark" size={18} color="#15803D" />
              <Text style={[{ fontSize: 15, color: colors.text }, FONTS.bold]}>3D Secure Güvenli Ödeme</Text>
            </View>
            <TouchableOpacity
              onPress={() => {
                const tok = threeDState.token;
                setThreeDState({ visible: false, url: '', token: '' });
                if (tok) {
                  fetch(`${BASE_URL}/api/reservation/payment-status?token=${encodeURIComponent(tok)}`)
                    .then((r) => r.json())
                    .then((stRes) => {
                      if (stRes?.ok && Number(stRes.durum) === 1 && stRes.reservation_code) {
                        setPaymentPaid(true);
                        setResultData({ ok: true, reservation_code: stRes.reservation_code, payment_gateway: 'kredi_karti', voucher: stRes.voucher || null });
                        setStep(3);
                      } else {
                        const msg = stRes?.hata_mesaji || '3D Secure ödeme işlemi tamamlanmadan kapatıldı.';
                        setFormError(msg);
                        Alert.alert('Ödeme Tamamlanamadı', msg);
                      }
                    })
                    .catch(() => {});
                }
              }}
              style={{ paddingHorizontal: 12, paddingVertical: 6, backgroundColor: colors.surface, borderRadius: 8 }}
            >
              <Text style={[{ fontSize: 13, color: colors.textMuted }, FONTS.bold]}>İptal / Kapat</Text>
            </TouchableOpacity>
          </View>
          {threeDState.url ? (
            <WebView
              source={{ uri: threeDState.url }}
              style={{ flex: 1 }}
              javaScriptEnabled
              domStorageEnabled
              startInLoadingState
              renderLoading={() => (
                <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.card }}>
                  <ActivityIndicator size="large" color={COLORS.primary} />
                  <Text style={[{ marginTop: 10, fontSize: 13, color: colors.textMuted }, FONTS.medium]}>Banka 3D Secure ekranı yükleniyor...</Text>
                </View>
              )}
              onShouldStartLoadWithRequest={(req) => {
                const u = String(req?.url || '');
                if (u.startsWith('duspatikasi://payment-result')) {
                  setThreeDState({ visible: false, url: '', token: '' });
                  if (u.includes('status=ok')) {
                    const mc = u.match(/[?&]code=([^&]+)/);
                    const resCode = mc ? decodeURIComponent(mc[1].replace(/\+/g, ' ')) : '';
                    setPaymentPaid(true);
                    setResultData({ ok: true, reservation_code: resCode, payment_gateway: 'kredi_karti' });
                    setStep(3);
                  } else {
                    const mh = u.match(/[?&]hata=([^&]+)/);
                    const failMsg = mh ? decodeURIComponent(mh[1].replace(/\+/g, ' ')) : '3D Secure ödemesi onaylanmadı.';
                    setFormError(failMsg);
                    Alert.alert('Ödeme Tamamlanamadı', failMsg);
                  }
                  return false;
                }
                return true;
              }}
              onNavigationStateChange={(nav) => {
                const u = String(nav?.url || '');
                if (u.startsWith('duspatikasi://payment-result')) {
                  setThreeDState({ visible: false, url: '', token: '' });
                  if (u.includes('status=ok')) {
                    const mc = u.match(/[?&]code=([^&]+)/);
                    const resCode = mc ? decodeURIComponent(mc[1].replace(/\+/g, ' ')) : '';
                    setPaymentPaid(true);
                    setResultData({ ok: true, reservation_code: resCode, payment_gateway: 'kredi_karti' });
                    setStep(3);
                  } else {
                    const mh = u.match(/[?&]hata=([^&]+)/);
                    const failMsg = mh ? decodeURIComponent(mh[1].replace(/\+/g, ' ')) : '3D Secure ödemesi onaylanmadı.';
                    setFormError(failMsg);
                    Alert.alert('Ödeme Tamamlanamadı', failMsg);
                  }
                }
              }}
            />
          ) : null}
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const createStyles = (colors, isDark) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.card,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backBtn: { padding: 4 },
  headerTitle: { ...FONTS.bold, fontSize: 16, color: colors.text },
  stepStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  stepItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  stepLine: { height: 1.5, flex: 1, minWidth: 10, backgroundColor: '#E2E8F0', marginHorizontal: 6 },
  stepDot: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#E2E8F0', alignItems: 'center', justifyContent: 'center' },
  stepDotActive: { backgroundColor: COLORS.primary },
  stepDotDone: { backgroundColor: '#15804E' },
  stepNum: { ...FONTS.bold, fontSize: 11, color: colors.textMuted },
  stepLbl: { ...FONTS.medium, fontSize: 11.5, color: colors.textMuted },
  summaryFlatCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 16,
  },
  summaryThumb: { width: 52, height: 52, borderRadius: 10 },
  kvRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  kvLabel: { ...FONTS.regular, fontSize: 12.5, color: colors.textMuted },
  kvVal: { ...FONTS.bold, fontSize: 12.5, color: colors.text },
  pointsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  promoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.card,
    overflow: 'hidden',
    height: 46,
  },
  promoInput: { ...FONTS.medium, flex: 1, paddingHorizontal: 14, fontSize: 13.5, color: colors.text, height: 44 },
  promoBtn: { backgroundColor: COLORS.primary, height: '100%', paddingHorizontal: 18, justifyContent: 'center', alignItems: 'center' },
  payGroup: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.card, overflow: 'hidden' },
  payGroupItem: { paddingHorizontal: 14, paddingVertical: 13 },
  payGroupHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardBadge: { borderWidth: 1, borderColor: colors.border, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 3, backgroundColor: colors.card },
  ctaRedBtn: {
    backgroundColor: COLORS.primary,
    height: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 6,
  },
  sslFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, marginTop: 4 },
  accCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    overflow: 'hidden',
  },
  accHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
  },
  accIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#FFF1F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  accTitle: { ...FONTS.bold, fontSize: 14, color: colors.text },
  accSub: { ...FONTS.regular, fontSize: 12, color: colors.textMuted, marginTop: 1 },
  accBody: { paddingHorizontal: 14, paddingBottom: 14, gap: 10, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 },
  accNextLink: { alignSelf: 'flex-end', paddingVertical: 4 },
  accNextText: { ...FONTS.bold, fontSize: 13, color: COLORS.primary },
  guestAccItem: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 14 },
  guestAccHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pillInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 46,
    borderRadius: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
  },
  pillInput: { ...FONTS.medium, flex: 1, height: 44, fontSize: 13.5, color: colors.text },
  payOptionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 13,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  payOptionCardActive: { borderColor: COLORS.primary, backgroundColor: '#FFF1F2' },
  scroll: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  tourBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
  },
  tourIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#FFF1F2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  tourBannerTitle: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 14, fontWeight: '700', color: colors.text, flex: 1 },
  cardBlock: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 16,
  },
  blockTitle: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 14.5, fontWeight: '700', color: colors.text, marginBottom: 12 },
  innerBox: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.card,
    overflow: 'hidden',
  },
  selectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  selectRowLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  selectRowLabel: { fontFamily: 'PlusJakartaSans_400Regular', fontSize: 13.5, color: colors.textMuted },
  selectRowVal: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 13.5, fontWeight: '700', color: colors.text, flex: 1 },
  divider: { height: 1, backgroundColor: colors.surface, marginHorizontal: 14 },
  dropdownWrap: { paddingHorizontal: 14, paddingBottom: 10, gap: 6 },
  dropdownItem: { paddingVertical: 8, paddingHorizontal: 10, borderRadius: 8, backgroundColor: colors.surface },
  dropdownItemActive: { backgroundColor: colors.surface },
  dropdownText: { fontSize: 13, color: colors.text },
  guestDropdown: { paddingHorizontal: 14, paddingBottom: 12, gap: 10 },
  roomBox: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 10, backgroundColor: '#FAFAFA' },
  roomTopRow: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 8, paddingBottom: 4 },
  roomTitle: { fontSize: 12.5, fontWeight: '700', color: colors.text },
  removeText: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  stepperLabel: { fontSize: 13, fontWeight: '700', color: colors.text },
  stepperSub: { fontSize: 11, color: colors.textMuted },
  counterBtns: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cBtnText: { fontSize: 16, fontWeight: '700', color: colors.text },
  cVal: { fontSize: 14, fontWeight: '800', color: colors.text },
  addRoomBtn: {
    backgroundColor: colors.card,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  addRoomText: { fontSize: 12.5, fontWeight: '700', color: colors.text },
  hotelOptionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  hotelOptionActive: { borderColor: COLORS.text, backgroundColor: colors.surface },
  hotelOptionName: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 13.5, fontWeight: '700', color: colors.text, flex: 1 },
  hotelPricePill: { backgroundColor: colors.surface, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  hotelPriceText: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 13, fontWeight: '700', color: colors.text },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  bottomLabel: { fontSize: 12, color: colors.textMuted },
  bottomTotal: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 18, fontWeight: '800', color: colors.text },
  nextBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 24,
    height: 44,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  nextBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14.5 },
  summaryCard: { backgroundColor: COLORS.navy, borderRadius: 16, padding: 16 },
  tourTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800', marginBottom: 4 },
  totalText: { color: '#FDA4AF', fontSize: 15, fontWeight: '700' },
  formCard: { backgroundColor: colors.card, borderRadius: 16, padding: 16 },
  label: { fontSize: 12.5, fontWeight: '700', color: colors.text, marginBottom: 6, marginTop: 10 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: colors.surface,
    height: 48,
    paddingHorizontal: 14,
    fontSize: 14,
    color: colors.text,
  },
  payRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  payChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  payChipActive: { borderColor: COLORS.primary, backgroundColor: '#FFF5F6' },
  payText: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  submitBtn: {
    backgroundColor: COLORS.primary,
    height: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 18,
  },
  submitText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  kvkkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16 },
  kvkkText: { fontSize: 12.5, color: colors.text, flex: 1, lineHeight: 18 },
  kvkkLink: { color: COLORS.primary, fontWeight: '700', textDecorationLine: 'underline' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', padding: 20 },
  modalCard: { backgroundColor: colors.card, borderRadius: 16, padding: 18 },
});
