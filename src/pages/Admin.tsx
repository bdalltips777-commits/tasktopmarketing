import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Settings, Check, X, Loader2, Copy, Shield, ShieldAlert, ShieldCheck, Layers, CreditCard, Image as ImageIcon, Calendar, Search, Edit2, Eye, User, Users, Gift, FileText, CheckCircle2, XCircle, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, RefreshCw, Filter, Sliders, Globe, Target, Wallet, FileSpreadsheet, ExternalLink, Download, Save, Clock, ListChecks, LogOut, Send, Radio } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { Navigate } from 'react-router-dom';
import { formatDateTime } from '../lib/dateUtils';
import { sendTelegramMessage, escapeTelegramHtml, formatBdTime } from '../lib/telegram';
import { isAdminRecord } from '../lib/adminAccess';
import { getUserPresence } from '../lib/presence';
import PanelModeSwitch from '../components/PanelModeSwitch';
import WithdrawControlPanel from '../components/WithdrawControlPanel';
import TargetsAndSpinAdmin from '../components/TargetsAndSpinAdmin';
import DepositAdminPanel from '../components/DepositAdminPanel';
import VerificationFeeAdminPanel from '../components/VerificationFeeAdminPanel';
import ReferralsAdminPanel, { normalizeReferralCategory } from '../components/ReferralsAdminPanel';
import TelegramAdminPanel from '../components/TelegramAdminPanel';
import MandatoryChannelsAdminPanel from '../components/MandatoryChannelsAdminPanel';
import {
  WithdrawSettingsConfig,
  WithdrawMethodName,
  DEFAULT_WITHDRAW_SETTINGS,
  loadWithdrawSettings,
  saveWithdrawSettings,
  getFeeForAmount,
} from '../lib/withdrawConfig';
import {
  DailyTargetRule,
  LuckySpinConfig,
  DEFAULT_DAILY_TARGETS,
  DEFAULT_LUCKY_SPIN_CONFIG,
  loadDailyTargetsConfig,
  saveDailyTargetsConfig,
  loadLuckySpinConfig,
  saveLuckySpinConfig,
} from '../lib/targetsAndSpinConfig';
import {
  DepositSettingsConfig,
  DEFAULT_DEPOSIT_SETTINGS,
  loadDepositSettings,
  saveDepositSettings,
} from '../lib/depositConfig';
import {
  VerificationFeeConfig,
  DEFAULT_VERIFICATION_FEE_CONFIG,
  loadVerificationFeeConfig,
  saveVerificationFeeConfig,
} from '../lib/verificationFeeConfig';
import {
  AutoBanConfig,
  DEFAULT_AUTO_BAN_CONFIG,
  loadAutoBanConfig,
  saveAutoBanConfig,
} from '../lib/autoBanConfig';
import {
  MicroJobMeta,
  DEFAULT_MICRO_JOB_META,
  loadMicroJobMetaMap,
  saveMicroJobMeta,
  deleteMicroJobMeta,
  resolveJobDetails,
} from '../lib/microJobMetaConfig';
import {
  ReferralRulesConfig,
  DEFAULT_REFERRAL_RULES_CONFIG,
  loadReferralRulesConfig,
  saveReferralRulesConfig,
  resolveSubmissionReferralTaskType,
  countUserQualifyingSubmissions,
} from '../lib/referralRulesConfig';

type NormalizedWithdrawalCategory = 'Pending' | 'Approved' | 'Rejected';

function normalizeWithdrawalStatus(status: unknown): NormalizedWithdrawalCategory {
  const s = String(status || '').trim().toLowerCase();
  if (s === 'approved' || s === 'paid' || s === 'completed' || s === 'success') {
    return 'Approved';
  }
  if (s === 'rejected' || s === 'cancelled' || s === 'canceled' || s === 'failed') {
    return 'Rejected';
  }
  return 'Pending';
}

function resolveWithdrawMethodConfig(
  methodName: unknown,
  settingsMap: WithdrawSettingsConfig
) {
  const m = String(methodName || '').trim().toLowerCase();
  if (m === 'bkash') return settingsMap.bKash;
  if (m === 'nagad') return settingsMap.Nagad;
  return undefined;
}

export default function Admin() {
  const { user, profile, isAdmin, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<'settings' | 'submissions' | 'withdrawals' | 'deposits' | 'verification_fee' | 'referrals' | 'users' | 'micro_jobs' | 'daily_jobs' | 'targets_spin' | 'gift_codes' | 'page_rules' | 'telegram' | 'mandatory_channels'>('settings');
  
  const [settings, setSettings] = useState<any>({
    gmail_price: 10.00,
    gmail_password: 'DefaultPass123',
    fb_price: 15.00,
    fb_password: 'DefaultPass123',
    ig_price: 12.00,
    ig_password: 'DefaultPass123',
    activation_fee: 0.00,
    referral_bonus: 5.00,
    referral_required_gmail_count: 1,
    min_withdraw: 50.00,
    banner_url: '',
    scrolling_notice: '',
    fb_status: true,
    ig_status: true,
    referral_domain: 'tasktopmarketing.onrender.com',
    telegram_support_link: '',
    telegram_channel_link: ''
  });
  
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [loadingWithdrawals, setLoadingWithdrawals] = useState(false);
  const [withdrawalsError, setWithdrawalsError] = useState<string | null>(null);
  const [usersData, setUsersData] = useState<any[]>([]);
  const [microJobs, setMicroJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [actioningId, setActioningId] = useState<string | null>(null);
  const [editingSubAmounts, setEditingSubAmounts] = useState<Record<string, string>>({});
  const [submissionsTab, setSubmissionsTab] = useState<'Pending' | 'Approved' | 'Rejected'>('Pending');
  const [submissionSearchQuery, setSubmissionSearchQuery] = useState('');
  const [submissionFilterCategory, setSubmissionFilterCategory] = useState('All');
  const [copiedEmails, setCopiedEmails] = useState(false);
  const [copiedAddressesOnly, setCopiedAddressesOnly] = useState(false);
  const [copiedSheet, setCopiedSheet] = useState(false);
  const [showSheetModal, setShowSheetModal] = useState(false);
  const [sheetIncludeHeaders, setSheetIncludeHeaders] = useState(true);
  const [withdrawalsTab, setWithdrawalsTab] = useState<'Pending' | 'Approved' | 'Rejected'>('Pending');
  const [newJob, setNewJob] = useState({
    title: '',
    description: '',
    instructions: '',
    region: DEFAULT_MICRO_JOB_META.region,
    duration: DEFAULT_MICRO_JOB_META.duration,
    max_workers: String(DEFAULT_MICRO_JOB_META.max_workers),
    reward_amount: '',
    require_screenshot: false,
  });
  const [microJobMetaMap, setMicroJobMetaMap] = useState<Record<string, MicroJobMeta>>({});
  const [editingMicroJob, setEditingMicroJob] = useState<{
    id: string;
    title: string;
    description: string;
    instructions: string;
    region: string;
    duration: string;
    max_workers: string;
    reward_amount: string;
    require_screenshot: boolean;
  } | null>(null);
  const [savingMicroJobEdit, setSavingMicroJobEdit] = useState(false);
  const [dailyJobs, setDailyJobs] = useState<any[]>([]);
  const [newDailyJob, setNewDailyJob] = useState({ title: '', description: '', reward_amount: '', require_screenshot: false });
  const [giftCodes, setGiftCodes] = useState<any[]>([]);
  const [newGiftCode, setNewGiftCode] = useState({ code: '', reward_amount: '', max_uses: '1' });
  const [selectedImageModal, setSelectedImageModal] = useState<string | null>(null);

  // User Management extra states
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [userSortBy, setUserSortBy] = useState<'newest' | 'oldest' | 'balance_high' | 'balance_low' | 'jobs_high' | 'referrals_high' | 'blocked_first' | 'recently_active'>('newest');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'active' | 'blocked'>('all');
  const [userPresenceFilter, setUserPresenceFilter] = useState<'all' | 'online' | 'recent'>('all');
  const [presenceNow, setPresenceNow] = useState<number>(() => Date.now());
  const [userPage, setUserPage] = useState(1);
  const [userPageSize, setUserPageSize] = useState<number>(50);
  const [isRefreshingUsers, setIsRefreshingUsers] = useState(false);
  const [editingUser, setEditingUser] = useState<any | null>(null);
  const [editBalanceValue, setEditBalanceValue] = useState<string>('');
  const [viewingUserDetails, setViewingUserDetails] = useState<any | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Page rules states
  const [pageRules, setPageRules] = useState<{gmail: string, facebook: string, instagram: string}>({
    gmail: '', facebook: '', instagram: ''
  });
  const [savingRules, setSavingRules] = useState(false);

  // Withdraw Method & Limit Control states
  const [withdrawSettings, setWithdrawSettings] = useState<WithdrawSettingsConfig>(DEFAULT_WITHDRAW_SETTINGS);
  const [savingWithdrawSettings, setSavingWithdrawSettings] = useState(false);
  const [showWithdrawControlsInTab, setShowWithdrawControlsInTab] = useState(false);

  // Daily Target & Lucky Spin Control states
  const [dailyTargetsConfig, setDailyTargetsConfig] = useState<DailyTargetRule[]>(DEFAULT_DAILY_TARGETS);
  const [savingDailyTargets, setSavingDailyTargets] = useState(false);
  const [luckySpinConfig, setLuckySpinConfig] = useState<LuckySpinConfig>(DEFAULT_LUCKY_SPIN_CONFIG);
  const [savingLuckySpin, setSavingLuckySpin] = useState(false);

  // Deposit Management states
  const [depositSettings, setDepositSettings] = useState<DepositSettingsConfig>(DEFAULT_DEPOSIT_SETTINGS);
  const [savingDepositSettings, setSavingDepositSettings] = useState(false);
  const [deposits, setDeposits] = useState<any[]>([]);

  // Account Verification Fee ("Add Fee") states
  const [verificationFeeConfig, setVerificationFeeConfig] = useState<VerificationFeeConfig>(
    DEFAULT_VERIFICATION_FEE_CONFIG
  );
  const [savingVerificationFeeConfig, setSavingVerificationFeeConfig] = useState(false);
  const [verificationFeeRequests, setVerificationFeeRequests] = useState<any[]>([]);
  const [referralsList, setReferralsList] = useState<any[]>([]);

  // Auto-Suspend / Success Rate Control states
  const [autoBanConfig, setAutoBanConfig] = useState<AutoBanConfig>(DEFAULT_AUTO_BAN_CONFIG);
  const [savingAutoBanConfig, setSavingAutoBanConfig] = useState(false);

  // Dynamic Referral Rules Control states
  const [referralRulesConfig, setReferralRulesConfig] = useState<ReferralRulesConfig>(
    DEFAULT_REFERRAL_RULES_CONFIG
  );
  const [savingReferralRules, setSavingReferralRules] = useState(false);

  // Confirmation modal states
  const [userToBlock, setUserToBlock] = useState<any | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Helper to show modern toasts
  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  // Fetch ALL users through iterative range pagination to bypass Supabase PostgREST default 1000 rows limit
  const fetchAllUsersData = async () => {
    setIsRefreshingUsers(true);
    try {
      let allUsers: any[] = [];
      let userFrom = 0;
      const userBatchSize = 1000;
      let hasMoreUsers = true;

      while (hasMoreUsers) {
        const { data: userChunk, error: uErr } = await supabase
          .from('profiles')
          .select('*')
          .order('created_at', { ascending: false })
          .range(userFrom, userFrom + userBatchSize - 1);

        if (uErr) {
          console.error('Error fetching users chunk:', uErr);
          break;
        }

        if (userChunk && userChunk.length > 0) {
          allUsers = allUsers.concat(userChunk);
          if (userChunk.length < userBatchSize) {
            hasMoreUsers = false;
          } else {
            userFrom += userBatchSize;
          }
        } else {
          hasMoreUsers = false;
        }
      }

      setUsersData(allUsers);
      return allUsers;
    } catch (e) {
      console.error('Error in fetchAllUsersData:', e);
      return [];
    } finally {
      setIsRefreshingUsers(false);
    }
  };

  useEffect(() => {
    if (!isAdmin) return;
    fetchAdminData();
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin || activeTab !== 'withdrawals') return;
    fetchWithdrawalsData();
  }, [isAdmin, activeTab]);

  // Keep relative offline minutes ("5m") ticking and refresh user presence while on User Management tab
  useEffect(() => {
    if (!isAdmin || activeTab !== 'users') return;

    const tickId = window.setInterval(() => {
      setPresenceNow(Date.now());
    }, 30000);

    const refreshId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchAllUsersData();
      }
    }, 60000);

    return () => {
      window.clearInterval(tickId);
      window.clearInterval(refreshId);
    };
  }, [isAdmin, activeTab]);

  const fetchAdminData = async () => {
    setLoading(true);
    try {
      const { data: sData, error: sErr } = await supabase
        .from('system_settings')
        .select('*')
        .eq('id', 1)
        .single();

      const { data: rulesData } = await supabase.from('page_rules').select('*');
      let ruleRequiredGmail = 0;
      if (rulesData) {
        const rulesMap: any = { gmail: '', facebook: '', instagram: '' };
        rulesData.forEach(r => {
          if (r.page_type === 'gmail' || r.page_type === 'facebook' || r.page_type === 'instagram') {
            rulesMap[r.page_type] = r.rules_text;
          } else if (r.page_type === 'referral_settings' && r.rules_text) {
            try {
              const parsed = JSON.parse(r.rules_text);
              if (parsed?.required_gmail_count) {
                ruleRequiredGmail = Number(parsed.required_gmail_count);
              }
            } catch {}
          }
        });
        setPageRules(rulesMap);
      }

      if (sData && !sErr) {
        const resolvedReqGmail = Math.max(
          1,
          Math.floor(Number(sData.referral_required_gmail_count || ruleRequiredGmail || 1))
        );
        setSettings({
          ...sData,
          referral_required_gmail_count: resolvedReqGmail,
        });
      }

      const [loadedWithdrawCfg, loadedTargetsCfg, loadedSpinCfg, loadedDepositCfg, loadedVerifyFeeCfg, loadedAutoBanCfg, loadedMicroJobMeta, loadedReferralRules] = await Promise.all([
        loadWithdrawSettings(),
        loadDailyTargetsConfig(),
        loadLuckySpinConfig(),
        loadDepositSettings(),
        loadVerificationFeeConfig(),
        loadAutoBanConfig(),
        loadMicroJobMetaMap(),
        loadReferralRulesConfig(),
      ]);
      setWithdrawSettings(loadedWithdrawCfg);
      setDailyTargetsConfig(loadedTargetsCfg);
      setLuckySpinConfig(loadedSpinCfg);
      setDepositSettings(loadedDepositCfg);
      setVerificationFeeConfig(loadedVerifyFeeCfg);
      setAutoBanConfig(loadedAutoBanCfg);
      setMicroJobMetaMap(loadedMicroJobMeta);
      setReferralRulesConfig(loadedReferralRules);

      let allSubmissions: any[] = [];
      
      // 1. Fetch Standard Submissions
      const { data: subData, error: subErr } = await supabase
        .from('submissions')
        .select(`*, profiles (id, full_name, email, phone_number)`)
        .order('created_at', { ascending: false });

      if (subData && !subErr) {
        allSubmissions.push(...subData.map((sub: any) => ({
          ...sub,
          table_source: 'submissions'
        })));
      } else {
        const { data: rawSubs } = await supabase.from('submissions').select('*').order('created_at', { ascending: false });
        if (rawSubs && rawSubs.length > 0) {
          const uIds = [...new Set(rawSubs.map(s => s.user_id))];
          const { data: profs } = await supabase.from('profiles').select('id, full_name, email, phone_number').in('id', uIds);
          const profMap = new Map((profs || []).map(p => [p.id, p]));
          allSubmissions.push(...rawSubs.map(s => ({
            ...s,
            profiles: profMap.get(s.user_id) || null,
            table_source: 'submissions'
          })));
        }
      }

      // 2. Fetch Micro Job Submissions with relationship fallback
      const { data: microSubData, error: microSubErr } = await supabase
        .from('micro_job_submissions')
        .select(`*, profiles (id, full_name, email, phone_number), micro_jobs(title, reward_amount)`)
        .order('created_at', { ascending: false });
      
      let finalMicroList: any[] = [];
      if (microSubData && !microSubErr) {
        finalMicroList = microSubData;
      } else {
        const { data: rawMicro } = await supabase.from('micro_job_submissions').select('*').order('created_at', { ascending: false });
        if (rawMicro && rawMicro.length > 0) {
          const uIds = [...new Set(rawMicro.map(s => s.user_id))];
          const jIds = [...new Set(rawMicro.map(s => s.job_id))];
          const [{ data: profs }, { data: mJobs }] = await Promise.all([
            supabase.from('profiles').select('id, full_name, email, phone_number').in('id', uIds),
            supabase.from('micro_jobs').select('id, title, reward_amount').in('id', jIds)
          ]);
          const pMap = new Map((profs || []).map(p => [p.id, p]));
          const jMap = new Map((mJobs || []).map(j => [j.id, j]));
          finalMicroList = rawMicro.map(s => ({
            ...s,
            profiles: pMap.get(s.user_id) || null,
            micro_jobs: jMap.get(s.job_id) || null
          }));
        }
      }

      if (finalMicroList && finalMicroList.length > 0) {
        allSubmissions.push(...finalMicroList.map((sub: any) => {
          let rawProof = sub.proof_text || '';
          let cleanProof = rawProof.split('[Screenshot Data:')[0].split('[Screenshot Proof:')[0].trim();
          let proofImage = sub.proof_image || null;

          if (!proofImage && (rawProof.includes('[Screenshot Data:') || rawProof.includes('[Screenshot Proof:'))) {
            const tag = rawProof.includes('[Screenshot Data:') ? '[Screenshot Data:' : '[Screenshot Proof:';
            const parts = rawProof.split(tag);
            if (parts[1]) {
              proofImage = parts[1].replace(']', '').trim();
            }
          }

          if (sub.status === 'Approved' || sub.status === 'Rejected') {
            proofImage = null;
          }

          return {
            id: sub.id,
            user_id: sub.user_id,
            job_id: sub.job_id,
            type: 'microjob',
            credentials_json: JSON.stringify({ proof: cleanProof, proof_image: proofImage, job_title: sub.micro_jobs?.title || 'Micro Job' }),
            price_at_submission: Number(sub.micro_jobs?.reward_amount || 0),
            status: sub.status || 'Pending',
            created_at: sub.created_at,
            profiles: sub.profiles,
            table_source: 'micro_job_submissions'
          };
        }));
      }

      // 3. Fetch Daily Job Submissions with relationship fallback
      const { data: dailySubData, error: dailySubErr } = await supabase
        .from('daily_job_submissions')
        .select(`*, profiles (id, full_name, email, phone_number), daily_jobs(title, reward_amount)`)
        .order('created_at', { ascending: false });
      
      let finalDailyList: any[] = [];
      if (dailySubData && !dailySubErr) {
        finalDailyList = dailySubData;
      } else {
        const { data: rawDaily } = await supabase.from('daily_job_submissions').select('*').order('created_at', { ascending: false });
        if (rawDaily && rawDaily.length > 0) {
          const uIds = [...new Set(rawDaily.map(s => s.user_id))];
          const jIds = [...new Set(rawDaily.map(s => s.job_id))];
          const [{ data: profs }, { data: dJobs }] = await Promise.all([
            supabase.from('profiles').select('id, full_name, email, phone_number').in('id', uIds),
            supabase.from('daily_jobs').select('id, title, reward_amount').in('id', jIds)
          ]);
          const pMap = new Map((profs || []).map(p => [p.id, p]));
          const jMap = new Map((dJobs || []).map(j => [j.id, j]));
          finalDailyList = rawDaily.map(s => ({
            ...s,
            profiles: pMap.get(s.user_id) || null,
            daily_jobs: jMap.get(s.job_id) || null
          }));
        }
      }

      if (finalDailyList && finalDailyList.length > 0) {
        allSubmissions.push(...finalDailyList.map((sub: any) => {
          let rawProof = sub.proof_text || '';
          let cleanProof = rawProof.split('[Screenshot Data:')[0].split('[Screenshot Proof:')[0].trim();
          let proofImage = sub.proof_image || null;

          if (!proofImage && (rawProof.includes('[Screenshot Data:') || rawProof.includes('[Screenshot Proof:'))) {
            const tag = rawProof.includes('[Screenshot Data:') ? '[Screenshot Data:' : '[Screenshot Proof:';
            const parts = rawProof.split(tag);
            if (parts[1]) {
              proofImage = parts[1].replace(']', '').trim();
            }
          }

          if (sub.status === 'Approved' || sub.status === 'Rejected') {
            proofImage = null;
          }

          return {
            id: sub.id,
            user_id: sub.user_id,
            job_id: sub.job_id,
            type: 'dailyjob',
            credentials_json: JSON.stringify({ proof: cleanProof, proof_image: proofImage, job_title: sub.daily_jobs?.title || 'Daily Job' }),
            price_at_submission: Number(sub.daily_jobs?.reward_amount || 0),
            status: sub.status || 'Pending',
            created_at: sub.created_at,
            profiles: sub.profiles,
            table_source: 'daily_job_submissions'
          };
        }));
      }

      const mappedSubs = allSubmissions.map((sub: any) => ({
        id: sub.id,
        user_id: sub.user_id,
        type: sub.type,
        credentials_json: sub.credentials_json,
        price_at_submission: sub.price_at_submission,
        status: sub.status,
        created_at: sub.created_at,
        table_source: sub.table_source,
        user: sub.profiles ? {
          fullName: sub.profiles.full_name || 'Unknown',
          email: sub.profiles.email || 'No email',
          phoneNumber: sub.profiles.phone_number || ''
        } : { fullName: 'Unknown', email: 'unknown' }
      }));
      mappedSubs.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      setSubmissions(mappedSubs);

      // Fetch all users first bypassing the 1000 limit so withdrawals & referrals resolve profiles cleanly
      const loadedUsers = await fetchAllUsersData();

      // Fetch all withdrawals safely without fragile strict FK joins
      await fetchWithdrawalsData(loadedUsers);

      const { data: jobsResponse } = await supabase.from('micro_jobs').select('*').order('created_at', { ascending: false });
      if (jobsResponse) setMicroJobs(jobsResponse);

      const { data: dailyJobsResponse } = await supabase.from('daily_jobs').select('*').order('created_at', { ascending: false });
      if (dailyJobsResponse) setDailyJobs(dailyJobsResponse);

      const { data: gcResponse } = await supabase.from('gift_codes').select('*').order('created_at', { ascending: false });
      if (gcResponse) setGiftCodes(gcResponse);

      try {
        const { data: depositsResp, error: depErr } = await supabase
          .from('deposits')
          .select('*, profiles (id, full_name, email)')
          .order('created_at', { ascending: false });
        if (!depErr && depositsResp) {
          setDeposits(
            depositsResp.map((d: any) => ({
              ...d,
              user_name: d.profiles?.full_name || 'Unknown',
              user_email: d.profiles?.email || '',
            }))
          );
        }
      } catch {}

      try {
        const { data: verifyResp, error: vErr } = await supabase
          .from('verification_fees')
          .select('*, profiles (id, full_name, email)')
          .order('created_at', { ascending: false });
        if (!vErr && verifyResp) {
          setVerificationFeeRequests(
            verifyResp.map((v: any) => ({
              ...v,
              user_name: v.profiles?.full_name || 'Unknown',
              user_email: v.profiles?.email || '',
            }))
          );
        }
      } catch {}

      await fetchReferralsData(loadedUsers, mappedSubs, Number(sData?.referral_bonus || 5.0));
    } catch (e) {
      console.error('Error fetching admin data:', e);
    } finally {
      setLoading(false);
    }
  };

  const fetchReferralsData = async (
    providedUsers?: any[],
    providedSubs?: any[],
    bonusFallback?: number
  ) => {
    try {
      const bonusVal = Number(bonusFallback ?? settings?.referral_bonus ?? 5.0);
      const userSource = providedUsers && providedUsers.length > 0 ? providedUsers : usersData;
      const profById = new Map((userSource || []).map((p: any) => [p.id, p]));

      // Query public.referrals directly with referrer & referred profile joins
      let allRefs: any[] | null = null;
      const { data: joinedRefs, error: refErr } = await supabase
        .from('referrals')
        .select(`
          *,
          referrer:profiles!referrer_id(id, full_name, email, telegram_username, telegram_id, auth_provider),
          referred:profiles!referred_user_id(id, full_name, email, telegram_username, telegram_id, auth_provider)
        `)
        .order('created_at', { ascending: false });

      if (!refErr && joinedRefs) {
        allRefs = joinedRefs;
      } else {
        // Fallback if FK relation names differ in schema cache
        const { data: rawRefs, error: rawRefErr } = await supabase
          .from('referrals')
          .select('*')
          .order('created_at', { ascending: false });
        if (!rawRefErr && rawRefs) {
          allRefs = rawRefs;
        } else if (refErr) {
          console.error('Error fetching referrals:', refErr);
        }
      }

      if (allRefs) {
        const subSource = providedSubs || submissions;
        const activeRules = await loadReferralRulesConfig();
        setReferralRulesConfig(activeRules);
        const activationSet = new Set(activeRules.allowed_activation_tasks);
        const expireSet = new Set(activeRules.allowed_expire_tasks);

        const gmailApprovedByUser = new Map<string, number>();
        const qualApprovedByUser = new Map<string, number>();
        const qualRejectedByUser = new Map<string, number>();

        subSource.forEach((s: any) => {
          const st = String(s.status || '').trim().toLowerCase();
          const taskType = resolveSubmissionReferralTaskType(s.table_source, s.type);
          if (!taskType) return;

          if (st === 'approved') {
            if (taskType === 'gmail') {
              gmailApprovedByUser.set(s.user_id, (gmailApprovedByUser.get(s.user_id) || 0) + 1);
            }
            if (activationSet.has(taskType)) {
              qualApprovedByUser.set(s.user_id, (qualApprovedByUser.get(s.user_id) || 0) + 1);
            }
          } else if (st === 'rejected') {
            if (expireSet.has(taskType)) {
              qualRejectedByUser.set(s.user_id, (qualRejectedByUser.get(s.user_id) || 0) + 1);
            }
          }
        });

        setReferralsList(
          allRefs.map((r: any) => {
            const joinedReferrer = Array.isArray(r.referrer) ? r.referrer[0] : r.referrer;
            const joinedReferred = Array.isArray(r.referred) ? r.referred[0] : r.referred;
            const referrer = joinedReferrer || profById.get(r.referrer_id);
            const referred = joinedReferred || profById.get(r.referred_user_id);

            return {
              id: r.id,
              referrer_id: r.referrer_id,
              referred_user_id: r.referred_user_id,
              reward_amount: Number(r.reward_amount || bonusVal),
              status: r.status ?? r.referral_status ?? 'pending',
              created_at: r.created_at,
              referrer_name: referrer?.full_name || 'Unknown',
              referrer_email: referrer?.email || '',
              referrer_tg_username: referrer?.telegram_username || null,
              referrer_auth_provider: referrer?.auth_provider || 'email',
              referred_name: referred?.full_name || 'Unknown',
              referred_email: referred?.email || '',
              referred_tg_username: referred?.telegram_username || null,
              referred_tg_id: referred?.telegram_id || null,
              referred_auth_provider: referred?.auth_provider || 'email',
              gmail_approved_count: gmailApprovedByUser.get(r.referred_user_id) || 0,
              qualifying_approved_count: qualApprovedByUser.get(r.referred_user_id) || 0,
              qualifying_rejected_count: qualRejectedByUser.get(r.referred_user_id) || 0,
            };
          })
        );
      }
    } catch (err) {
      console.error('Error loading referrals:', err);
    }
  };

  const fetchWithdrawalsData = async (providedUsers?: any[]) => {
    setLoadingWithdrawals(true);
    setWithdrawalsError(null);
    try {
      let allWiths: any[] = [];
      let wFrom = 0;
      const wBatchSize = 1000;
      let hasMoreW = true;
      let lastFetchError: string | null = null;

      // Query withdrawals directly without strict FK join so schema/FK quirks never block results
      while (hasMoreW) {
        const { data: wChunk, error: wErr } = await supabase
          .from('withdrawals')
          .select('*')
          .order('created_at', { ascending: false })
          .range(wFrom, wFrom + wBatchSize - 1);

        if (wErr) {
          console.error('Error fetching withdrawals batch:', wErr);
          if (wFrom === 0) {
            const { data: simpleData, error: simpleErr } = await supabase
              .from('withdrawals')
              .select('*');
            if (!simpleErr && Array.isArray(simpleData)) {
              allWiths = [...simpleData].sort(
                (a: any, b: any) =>
                  new Date(b?.created_at || 0).getTime() - new Date(a?.created_at || 0).getTime()
              );
            } else {
              lastFetchError = simpleErr?.message || wErr.message;
            }
          } else {
            lastFetchError = wErr.message;
          }
          break;
        }

        if (wChunk && wChunk.length > 0) {
          allWiths = allWiths.concat(wChunk);
          if (wChunk.length < wBatchSize) {
            hasMoreW = false;
          } else {
            wFrom += wBatchSize;
          }
        } else {
          hasMoreW = false;
        }
      }

      if (lastFetchError) {
        setWithdrawalsError(lastFetchError);
      }

      const userSource = providedUsers && providedUsers.length > 0 ? providedUsers : usersData;
      const profById = new Map<string, any>((userSource || []).map((p: any) => [p.id, p]));

      // Safety net: fetch any withdrawal user_id missing from profById in safe chunks of 100
      const missingUserIds = Array.from(
        new Set(
          allWiths
            .map((w: any) => w.user_id)
            .filter((uid: any) => typeof uid === 'string' && uid.length > 0 && !profById.has(uid))
        )
      );

      for (let i = 0; i < missingUserIds.length; i += 100) {
        const chunkIds = missingUserIds.slice(i, i + 100);
        const { data: extraProfs } = await supabase
          .from('profiles')
          .select('id, full_name, email, phone_number, telegram_username, auth_provider')
          .in('id', chunkIds);

        (extraProfs || []).forEach((p: any) => {
          profById.set(p.id, p);
        });
      }

      const mappedWiths = allWiths.map((w: any) => {
        const prof = profById.get(w.user_id) || null;
        const cleanTg = prof?.telegram_username
          ? String(prof.telegram_username).replace(/^@/, '').trim()
          : '';
        const resolvedMethod = String(
          w.payment_method ?? w.method ?? w.gateway ?? 'Unknown'
        ).trim();
        const resolvedAccount = String(
          w.account_number ?? w.number ?? w.phone ?? w.account ?? ''
        ).trim();

        return {
          id: w.id,
          user_id: w.user_id,
          amount: Number(w.amount || 0),
          paymentMethod: resolvedMethod || 'Unknown',
          accountNumber: resolvedAccount,
          status: w.status ?? 'pending',
          created_at: w.created_at,
          user: prof
            ? {
                fullName: prof.full_name?.trim() || (cleanTg ? `@${cleanTg}` : 'Unknown User'),
                email: prof.email?.trim() || '',
                telegramUsername: cleanTg || null,
                authProvider: prof.auth_provider || 'email',
                phoneNumber: prof.phone_number || '',
              }
            : {
                fullName: 'Unknown User',
                email: '',
                telegramUsername: null,
                authProvider: 'email',
                phoneNumber: '',
              },
        };
      });

      setWithdrawals(mappedWiths);
    } catch (err: any) {
      console.error('Error in fetchWithdrawalsData:', err);
      setWithdrawalsError(err?.message || 'উইথড্র তালিকা লোড করতে সমস্যা হয়েছে।');
    } finally {
      setLoadingWithdrawals(false);
    }
  };

  const handleApproveReferral = async (refRow: any) => {
    setActioningId(refRow.id);
    try {
      const exactBonus = Number(settings?.referral_bonus || refRow.reward_amount || 5.0);
      let nextStatus = 'completed';
      let { error } = await supabase
        .from('referrals')
        .update({ status: nextStatus, reward_amount: exactBonus })
        .eq('id', refRow.id)
        .in('status', ['Pending', 'pending']);

      if (error && (error.code === '23514' || error.message?.toLowerCase().includes('check'))) {
        nextStatus = 'Active';
        const retry = await supabase
          .from('referrals')
          .update({ status: nextStatus, reward_amount: exactBonus })
          .eq('id', refRow.id)
          .in('status', ['Pending', 'pending']);
        error = retry.error;
      }

      if (error) throw new Error(error.message);

      setReferralsList((prev) =>
        prev.map((r) => (r.id === refRow.id ? { ...r, status: nextStatus, reward_amount: exactBonus } : r))
      );
      showToast(`রেফারেল অ্যাপ্রুভ হয়েছে এবং ৳${exactBonus.toFixed(2)} বোনাস যুক্ত হয়েছে!`, 'success');
    } catch (err: any) {
      showToast('Error approving referral: ' + err.message, 'error');
    } finally {
      setActioningId(null);
    }
  };

  const handleExpireReferral = async (refRow: any) => {
    setActioningId(refRow.id);
    try {
      let nextStatus = 'expired';
      let { error } = await supabase
        .from('referrals')
        .update({ status: nextStatus })
        .eq('id', refRow.id)
        .in('status', ['Pending', 'pending']);

      if (error && (error.code === '23514' || error.message?.toLowerCase().includes('check'))) {
        nextStatus = 'Expired';
        const retry = await supabase
          .from('referrals')
          .update({ status: nextStatus })
          .eq('id', refRow.id)
          .in('status', ['Pending', 'pending']);
        error = retry.error;
      }

      if (error) throw new Error(error.message);

      setReferralsList((prev) =>
        prev.map((r) => (r.id === refRow.id ? { ...r, status: nextStatus } : r))
      );
      showToast('রেফারেল বাতিল (Expired) করা হয়েছে।', 'success');
    } catch (err: any) {
      showToast('Error rejecting referral: ' + err.message, 'error');
    } finally {
      setActioningId(null);
    }
  };

  const handleSaveReferralRules = async (cfgToSave: ReferralRulesConfig) => {
    setSavingReferralRules(true);
    try {
      const res = await saveReferralRulesConfig(cfgToSave);
      if (!res.success) {
        throw new Error(res.error || 'Failed to save referral rules');
      }
      setReferralRulesConfig(res.normalized);
      setSettings((prev: any) => ({
        ...prev,
        referral_required_gmail_count: res.normalized.required_approved_count,
      }));
      await fetchReferralsData();
      showToast('রেফারেল রুলস সফলভাবে সেভ হয়েছে!', 'success');
    } catch (err: any) {
      showToast('Error saving referral rules: ' + (err?.message || 'Unknown error'), 'error');
    } finally {
      setSavingReferralRules(false);
    }
  };

  const handleResetLeaderboard = async () => {
    if (!window.confirm('Are you sure you want to reset the leaderboard? This will clear all referral counts displayed on the leaderboard.')) return;
    
    try {
      const now = new Date().toISOString();
      const { error } = await supabase
        .from('leaderboard_settings')
        .upsert({ id: 1, last_reset_at: now });
        
      if (error) throw error;
      showToast('Leaderboard has been reset successfully.', 'success');
    } catch (err: any) {
      console.error(err);
      showToast('Error resetting leaderboard: ' + err.message, 'error');
    }
  };

  const handleSettingsChange = (key: string, value: any) => {
    setSettings((prev: any) => ({ ...prev, [key]: value }));
  };
  
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    try {
      if (!event.target.files || event.target.files.length === 0) {
        return;
      }
      const file = event.target.files[0];
      const fileExt = file.name.split('.').pop();
      const fileName = `${Math.random()}.${fileExt}`;
      const filePath = `${fileName}`;

      setUploadingImage(true);

      const { error: uploadError } = await supabase.storage
        .from('banners')
        .upload(filePath, file);

      if (uploadError) {
        throw uploadError;
      }

      const { data } = supabase.storage
        .from('banners')
        .getPublicUrl(filePath);

      if (data && data.publicUrl) {
        handleSettingsChange('banner_url', data.publicUrl);
        alert('ছবি সফলভাবে আপলোড হয়েছে!');
      }
    } catch (error: any) {
      alert('Error uploading image: ' + error.message);
    } finally {
      setUploadingImage(false);
    }
  };

  const savePageRules = async () => {
    setSavingRules(true);
    try {
      const updates = [
        { page_type: 'gmail', rules_text: pageRules.gmail, updated_at: new Date().toISOString() },
        { page_type: 'facebook', rules_text: pageRules.facebook, updated_at: new Date().toISOString() },
        { page_type: 'instagram', rules_text: pageRules.instagram, updated_at: new Date().toISOString() }
      ];
      
      const { error } = await supabase.from('page_rules').upsert(updates, { onConflict: 'page_type' });
      if (error) throw error;
      showToast('Page rules saved successfully!', 'success');
    } catch (e: any) {
      showToast(e.message || 'Error saving page rules', 'error');
    } finally {
      setSavingRules(false);
    }
  };

  const handleSaveWithdrawSettings = async (configToSave?: WithdrawSettingsConfig) => {
    const targetConfig = configToSave || withdrawSettings;
    setSavingWithdrawSettings(true);
    try {
      const res = await saveWithdrawSettings(targetConfig);
      if (!res.success) {
        throw new Error(res.error || 'Failed to save withdraw settings');
      }
      showToast('বিকাশ ও নগদ উইথড্র কন্ট্রোল সফলভাবে সেভ হয়েছে!', 'success');
    } catch (e: any) {
      console.error(e);
      showToast('Error saving withdraw settings: ' + (e?.message || 'Unknown error'), 'error');
    } finally {
      setSavingWithdrawSettings(false);
    }
  };

  const handleSaveAutoBanConfig = async (cfgToSave?: AutoBanConfig) => {
    const targetCfg = cfgToSave || autoBanConfig;
    setSavingAutoBanConfig(true);
    try {
      const res = await saveAutoBanConfig(targetCfg);
      if (!res.success) {
        throw new Error(res.error || 'Failed to save auto-ban settings');
      }
      setAutoBanConfig(targetCfg);
      showToast('সাকসেস রেট ও অটো-ব্যান সেটিংস সফলভাবে সেভ হয়েছে!', 'success');
    } catch (e: any) {
      console.error(e);
      showToast('Error saving auto-ban settings: ' + (e?.message || 'Unknown error'), 'error');
    } finally {
      setSavingAutoBanConfig(false);
    }
  };

  const handleSaveDailyTargets = async (targetsToSave?: DailyTargetRule[]) => {
    const targetList = targetsToSave || dailyTargetsConfig;
    setSavingDailyTargets(true);
    try {
      const res = await saveDailyTargetsConfig(targetList);
      if (!res.success) throw new Error(res.error || 'Failed to save daily targets');
      showToast('ডেইলি টার্গেট সেটিংস সফলভাবে সেভ হয়েছে!', 'success');
    } catch (e: any) {
      console.error(e);
      showToast('Error saving daily targets: ' + (e?.message || 'Unknown error'), 'error');
    } finally {
      setSavingDailyTargets(false);
    }
  };

  const handleSaveLuckySpin = async (cfgToSave?: LuckySpinConfig) => {
    const targetCfg = cfgToSave || luckySpinConfig;
    setSavingLuckySpin(true);
    try {
      const res = await saveLuckySpinConfig(targetCfg);
      if (!res.success) throw new Error(res.error || 'Failed to save lucky spin settings');
      showToast('লাকি স্পিন সেটিংস সফলভাবে সেভ হয়েছে!', 'success');
    } catch (e: any) {
      console.error(e);
      showToast('Error saving lucky spin settings: ' + (e?.message || 'Unknown error'), 'error');
    } finally {
      setSavingLuckySpin(false);
    }
  };

  const handleSaveDepositSettings = async (cfgToSave?: DepositSettingsConfig) => {
    const targetCfg = cfgToSave || depositSettings;
    setSavingDepositSettings(true);
    try {
      const res = await saveDepositSettings(targetCfg);
      if (!res.success) throw new Error(res.error || 'Failed to save deposit settings');
      showToast('ডিপোজিট সেটিংস সফলভাবে সেভ হয়েছে!', 'success');
    } catch (e: any) {
      console.error(e);
      showToast('Error saving deposit settings: ' + (e?.message || 'Unknown error'), 'error');
    } finally {
      setSavingDepositSettings(false);
    }
  };

  const handleApproveDeposit = async (dep: any) => {
    setActioningId(dep.id);
    try {
      const { data, error: rpcErr } = await supabase.rpc('approve_deposit', {
        p_deposit_id: dep.id,
      });
      if (rpcErr) throw new Error(rpcErr.message);
      const result = Array.isArray(data) ? data[0] : data;
      if (!result?.success) {
        throw new Error(result?.error || 'Could not approve deposit');
      }

      setDeposits((prev) =>
        prev.map((d) => (d.id === dep.id ? { ...d, status: 'Approved' } : d))
      );
      showToast(`৳${Number(dep.amount).toFixed(2)} ডিপোজিট অ্যাপ্রুভ করা হয়েছে!`, 'success');

      void sendTelegramMessage(
        `✅ <b>Deposit Approved</b>\n\n` +
          `👤 <b>User:</b> ${escapeTelegramHtml(dep.user_name || 'User')}\n` +
          `📧 <b>Email:</b> ${escapeTelegramHtml(dep.user_email || '')}\n` +
          `📱 <b>Method:</b> ${escapeTelegramHtml(dep.payment_method)}\n` +
          `💰 <b>Amount:</b> ৳${Number(dep.amount).toFixed(2)}\n` +
          `🧾 <b>TrxID:</b> <code>${escapeTelegramHtml(dep.transaction_id)}</code>\n` +
          `🕒 <b>Time:</b> ${escapeTelegramHtml(formatBdTime())}`,
        'deposit_approved'
      );
    } catch (e: any) {
      console.error(e);
      showToast('Error approving deposit: ' + (e?.message || 'Unknown error'), 'error');
    } finally {
      setActioningId(null);
    }
  };

  const handleRejectDeposit = async (dep: any) => {
    setActioningId(dep.id);
    try {
      const { data, error: rpcErr } = await supabase.rpc('reject_deposit', {
        p_deposit_id: dep.id,
        p_note: '',
      });
      if (rpcErr) throw new Error(rpcErr.message);
      const result = Array.isArray(data) ? data[0] : data;
      if (!result?.success) {
        throw new Error(result?.error || 'Could not reject deposit');
      }

      setDeposits((prev) =>
        prev.map((d) => (d.id === dep.id ? { ...d, status: 'Rejected' } : d))
      );
      showToast('ডিপোজিট রিকোয়েস্ট রিজেক্ট করা হয়েছে।', 'success');

      void sendTelegramMessage(
        `❌ <b>Deposit Rejected</b>\n\n` +
          `👤 <b>User:</b> ${escapeTelegramHtml(dep.user_name || 'User')}\n` +
          `📧 <b>Email:</b> ${escapeTelegramHtml(dep.user_email || '')}\n` +
          `📱 <b>Method:</b> ${escapeTelegramHtml(dep.payment_method)}\n` +
          `💰 <b>Amount:</b> ৳${Number(dep.amount).toFixed(2)}\n` +
          `🧾 <b>TrxID:</b> <code>${escapeTelegramHtml(dep.transaction_id)}</code>\n` +
          `🕒 <b>Time:</b> ${escapeTelegramHtml(formatBdTime())}`,
        'deposit_rejected'
      );
    } catch (e: any) {
      console.error(e);
      showToast('Error rejecting deposit: ' + (e?.message || 'Unknown error'), 'error');
    } finally {
      setActioningId(null);
    }
  };

  const handleSaveVerificationFeeConfig = async (cfgToSave?: VerificationFeeConfig) => {
    const targetCfg = cfgToSave || verificationFeeConfig;
    setSavingVerificationFeeConfig(true);
    try {
      const res = await saveVerificationFeeConfig(targetCfg);
      if (!res.success) throw new Error(res.error || 'Failed to save verification fee settings');
      showToast('এড ফি / ভেরিফিকেশন ফি সেটিংস সফলভাবে সেভ হয়েছে!', 'success');
    } catch (e: any) {
      console.error(e);
      showToast('Error saving verification fee settings: ' + (e?.message || 'Unknown error'), 'error');
    } finally {
      setSavingVerificationFeeConfig(false);
    }
  };

  const handleApproveVerificationFee = async (req: any) => {
    setActioningId(req.id);
    try {
      const { data, error: rpcErr } = await supabase.rpc('approve_verification_fee', {
        p_fee_id: req.id,
      });

      if (rpcErr) {
        if (rpcErr.message?.includes('Could not find the function')) {
          const { error: updReqErr } = await supabase
            .from('verification_fees')
            .update({ status: 'Approved', processed_at: new Date().toISOString() })
            .eq('id', req.id)
            .eq('status', 'Pending');
          if (updReqErr) throw new Error(updReqErr.message);

          const { error: updProfErr } = await supabase
            .from('profiles')
            .update({ is_verified: true })
            .eq('id', req.user_id);
          if (updProfErr) throw new Error(updProfErr.message);
        } else {
          throw new Error(rpcErr.message);
        }
      } else {
        const result = Array.isArray(data) ? data[0] : data;
        if (!result?.success) {
          throw new Error(result?.error || 'Could not approve verification request');
        }
      }

      setVerificationFeeRequests((prev) =>
        prev.map((r) => (r.id === req.id ? { ...r, status: 'Approved' } : r))
      );
      setUsersData((prev) =>
        prev.map((u) => (u.id === req.user_id ? { ...u, is_verified: true } : u))
      );
      showToast('একাউন্ট সফলভাবে ভেরিফাই ও অ্যাপ্রুভ করা হয়েছে!', 'success');

      void sendTelegramMessage(
        `✅ <b>Account Verified (Add Fee Approved)</b>\n\n` +
          `👤 <b>User:</b> ${escapeTelegramHtml(req.user_name || 'User')}\n` +
          `📧 <b>Email:</b> ${escapeTelegramHtml(req.user_email || '')}\n` +
          `📱 <b>Method:</b> ${escapeTelegramHtml(req.payment_method)}\n` +
          `💰 <b>Fee Paid:</b> ৳${Number(req.amount).toFixed(2)}\n` +
          `🧾 <b>TrxID:</b> <code>${escapeTelegramHtml(req.transaction_id)}</code>\n` +
          `🕒 <b>Time:</b> ${escapeTelegramHtml(formatBdTime())}`,
        'verification_fee_approved'
      );
    } catch (e: any) {
      console.error(e);
      showToast('Error approving verification fee: ' + (e?.message || 'Unknown error'), 'error');
    } finally {
      setActioningId(null);
    }
  };

  const handleRejectVerificationFee = async (req: any) => {
    setActioningId(req.id);
    try {
      const { data, error: rpcErr } = await supabase.rpc('reject_verification_fee', {
        p_fee_id: req.id,
        p_note: '',
      });

      if (rpcErr) {
        if (rpcErr.message?.includes('Could not find the function')) {
          const { error: updErr } = await supabase
            .from('verification_fees')
            .update({ status: 'Rejected', processed_at: new Date().toISOString() })
            .eq('id', req.id)
            .eq('status', 'Pending');
          if (updErr) throw new Error(updErr.message);
        } else {
          throw new Error(rpcErr.message);
        }
      } else {
        const result = Array.isArray(data) ? data[0] : data;
        if (!result?.success) {
          throw new Error(result?.error || 'Could not reject verification request');
        }
      }

      setVerificationFeeRequests((prev) =>
        prev.map((r) => (r.id === req.id ? { ...r, status: 'Rejected' } : r))
      );
      showToast('ভেরিফিকেশন রিকোয়েস্ট রিজেক্ট করা হয়েছে।', 'success');

      void sendTelegramMessage(
        `❌ <b>Verification Fee Rejected</b>\n\n` +
          `👤 <b>User:</b> ${escapeTelegramHtml(req.user_name || 'User')}\n` +
          `📧 <b>Email:</b> ${escapeTelegramHtml(req.user_email || '')}\n` +
          `📱 <b>Method:</b> ${escapeTelegramHtml(req.payment_method)}\n` +
          `💰 <b>Amount:</b> ৳${Number(req.amount).toFixed(2)}\n` +
          `🧾 <b>TrxID:</b> <code>${escapeTelegramHtml(req.transaction_id)}</code>\n` +
          `🕒 <b>Time:</b> ${escapeTelegramHtml(formatBdTime())}`,
        'verification_fee_rejected'
      );
    } catch (e: any) {
      console.error(e);
      showToast('Error rejecting verification fee: ' + (e?.message || 'Unknown error'), 'error');
    } finally {
      setActioningId(null);
    }
  };

  const handleToggleUserVerified = async (usr: any) => {
    const nextVal = !usr.is_verified;
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ is_verified: nextVal })
        .eq('id', usr.id);
      if (error) throw new Error(error.message);
      setUsersData((prev) =>
        prev.map((u) => (u.id === usr.id ? { ...u, is_verified: nextVal } : u))
      );
      showToast(
        nextVal ? 'ইউজার একাউন্ট ভেরিফাই করা হয়েছে ✓' : 'ইউজারের ভেরিফিকেশন বাতিল করা হয়েছে',
        'success'
      );
    } catch (e: any) {
      showToast('Error updating verification status: ' + (e?.message || 'Unknown error'), 'error');
    }
  };

  const saveSettings = async () => {
    setSaving(true);
    try {
      const safeReqGmailCount = Math.max(
        1,
        Math.floor(Number(settings.referral_required_gmail_count || 1))
      );

      const payload = {
        id: 1,
        gmail_price: Number(settings.gmail_price || 0),
        gmail_password: settings.gmail_password,
        fb_price: Number(settings.fb_price || 0),
        fb_password: settings.fb_password,
        ig_price: Number(settings.ig_price || 0),
        ig_password: settings.ig_password,
        activation_fee: Number(settings.activation_fee || 0),
        referral_bonus: Number(settings.referral_bonus || 0),
        referral_required_gmail_count: safeReqGmailCount,
        min_withdraw: Number(settings.min_withdraw || 50.00),
        banner_url: settings.banner_url,
        scrolling_notice: settings.scrolling_notice || '',
        gmail_status: settings.gmail_status !== false,
        fb_status: settings.fb_status !== false,
        ig_status: settings.ig_status !== false,
        referral_domain: settings.referral_domain,
        telegram_support_link: settings.telegram_support_link || '',
        telegram_channel_link: settings.telegram_channel_link || ''
      };

      // Sync legacy settings tab count while preserving all dynamic referral rules
      const syncedReferralRules: ReferralRulesConfig = {
        ...referralRulesConfig,
        required_approved_count: safeReqGmailCount,
        required_gmail_count: safeReqGmailCount,
      };
      await saveReferralRulesConfig(syncedReferralRules);
      setReferralRulesConfig(syncedReferralRules);

      const { error } = await supabase
        .from('system_settings')
        .upsert(payload);

      if (error) {
        if (
          error.message.includes('scrolling_notice') ||
          error.message.includes('min_withdraw') ||
          error.message.includes('telegram_') ||
          error.message.includes('gmail_status') ||
          error.message.includes('referral_required_gmail_count')
        ) {
          delete (payload as any).scrolling_notice;
          delete (payload as any).min_withdraw;
          delete (payload as any).telegram_support_link;
          delete (payload as any).telegram_channel_link;
          delete (payload as any).gmail_status;
          delete (payload as any).referral_required_gmail_count;
          const { error: fallbackError } = await supabase.from('system_settings').upsert(payload);
          if (fallbackError) throw new Error(fallbackError.message);
          await saveWithdrawSettings(withdrawSettings);
          await saveAutoBanConfig(autoBanConfig);
          showToast('Settings saved! (Run SUPABASE_GMAIL_ONLY_REFERRAL.sql if DB column missing)', 'success');
          return;
        }
        throw new Error(error.message);
      }
      await saveWithdrawSettings(withdrawSettings);
      await saveAutoBanConfig(autoBanConfig);
      showToast('Settings saved successfully!', 'success');
    } catch (e: any) {
      console.error(e);
      showToast('Error saving settings: ' + e.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleApproveSubmission = async (submission: any) => {
    setActioningId(submission.id);
    try {
      const editedRaw = editingSubAmounts[submission.id];
      const parsedEdited =
        editedRaw !== undefined && editedRaw.trim() !== '' ? Number(editedRaw) : NaN;
      const finalApproveAmount =
        !isNaN(parsedEdited) && parsedEdited >= 0
          ? parsedEdited
          : Number(submission.price_at_submission || 0);

      if (!submission.table_source || submission.table_source === 'submissions') {
        const { data: approved, error: rpcError } = await supabase.rpc('approve_submission', {
          sub_id: submission.id,
          target_user_id: submission.user_id,
          amount: finalApproveAmount
        });

        if (rpcError) throw new Error(rpcError.message);
        if (!approved) throw new Error('Submission could not be approved. It may have already been processed.');

        // Ensure submission row records the custom approved amount if Admin edited it
        if (finalApproveAmount !== Number(submission.price_at_submission || 0)) {
          await supabase
            .from('submissions')
            .update({ price_at_submission: finalApproveAmount })
            .eq('id', submission.id);
        }
      } else {
        const { data: checkSub } = await supabase.from(submission.table_source).select('status').eq('id', submission.id).single();
        if (checkSub?.status !== 'Pending') {
          throw new Error('This submission was already processed or is no longer pending.');
        }

        let rewardAmount = finalApproveAmount;
        if (rewardAmount <= 0 && submission.job_id) {
          const parentTable = submission.table_source === 'daily_job_submissions' ? 'daily_jobs' : 'micro_jobs';
          const { data: parentJob } = await supabase.from(parentTable).select('reward_amount').eq('id', submission.job_id).single();
          if (parentJob?.reward_amount) {
            rewardAmount = Number(parentJob.reward_amount);
          }
        }

        const { data: userProfile, error: profileError } = await supabase.from('profiles').select('wallet_balance').eq('id', submission.user_id).single();
        if (profileError && profileError.code !== 'PGRST116') throw profileError;

        const currentBal = Number(userProfile?.wallet_balance || 0);
        const newBalance = currentBal + rewardAmount;
        const { error: balanceError } = await supabase.from('profiles').update({ wallet_balance: newBalance }).eq('id', submission.user_id);
        if (balanceError) throw balanceError;

        if (submission.table_source === 'micro_job_submissions' || submission.table_source === 'daily_job_submissions') {
          let { error: subError } = await supabase
            .from(submission.table_source)
            .update({ status: 'Approved', proof_image: null })
            .eq('id', submission.id)
            .eq('status', 'Pending');

          if (subError && subError.message.includes('proof_image')) {
            const { error: fbErr } = await supabase.from(submission.table_source).update({ status: 'Approved' }).eq('id', submission.id).eq('status', 'Pending');
            if (fbErr) throw fbErr;
          } else if (subError) {
            throw subError;
          }
        } else {
          const { error: subError } = await supabase.from(submission.table_source).update({ status: 'Approved' }).eq('id', submission.id).eq('status', 'Pending');
          if (subError) throw subError;
        }
      }

      // DYNAMIC ADMIN-CONTROLLED REFERRAL ACTIVATION:
      // Reads activation toggle, required approved count, and selected task types from page_rules.
      const subTaskType = resolveSubmissionReferralTaskType(submission.table_source, submission.type);
      const latestRefRules = await loadReferralRulesConfig();
      setReferralRulesConfig(latestRefRules);

      const qualifiesForActivation =
        !latestRefRules.activation_condition_enabled ||
        Boolean(subTaskType && latestRefRules.allowed_activation_tasks.includes(subTaskType));

      if (qualifiesForActivation) {
        const { data: sysSettings } = await supabase
          .from('system_settings')
          .select('referral_bonus')
          .eq('id', 1)
          .maybeSingle();

        const exactBonus = Number(sysSettings?.referral_bonus ?? settings?.referral_bonus ?? 5.0);
        const totalQualApproved = latestRefRules.activation_condition_enabled
          ? await countUserQualifyingSubmissions(
              submission.user_id,
              latestRefRules.allowed_activation_tasks,
              'approved'
            )
          : latestRefRules.required_approved_count;

        // Ensure a referral row exists if user was referred
        const { data: existingRefs, error: refError } = await supabase
          .from('referrals')
          .select('*')
          .eq('referred_user_id', submission.user_id);

        let currentRefRow = !refError && existingRefs && existingRefs.length > 0 ? existingRefs[0] : null;
        if (!currentRefRow) {
          const { data: userProfile } = await supabase
            .from('profiles')
            .select('referred_by')
            .eq('id', submission.user_id)
            .maybeSingle();

          if (userProfile?.referred_by && userProfile.referred_by !== submission.user_id) {
            const { data: newRef } = await supabase
              .from('referrals')
              .insert({
                referrer_id: userProfile.referred_by,
                referred_user_id: submission.user_id,
                reward_amount: exactBonus,
                status: 'Pending',
              })
              .select()
              .maybeSingle();
            if (newRef) currentRefRow = newRef;
          }
        }

        const shouldActivate =
          !latestRefRules.activation_condition_enabled ||
          totalQualApproved >= latestRefRules.required_approved_count;

        if (currentRefRow && shouldActivate) {
          if (normalizeReferralCategory(currentRefRow.status) === 'Pending') {
            await supabase
              .from('referrals')
              .update({
                status: 'Active',
                reward_amount: exactBonus,
              })
              .eq('referred_user_id', submission.user_id)
              .in('status', ['Pending', 'pending']);
          }

          setReferralsList((prev) =>
            prev.map((r) =>
              r.referred_user_id === submission.user_id
                ? {
                    ...r,
                    status: normalizeReferralCategory(r.status) === 'Pending' ? 'Active' : r.status,
                    reward_amount: exactBonus,
                    qualifying_approved_count: totalQualApproved,
                    gmail_approved_count:
                      subTaskType === 'gmail' ? r.gmail_approved_count + 1 : r.gmail_approved_count,
                  }
                : r
            )
          );
        } else {
          setReferralsList((prev) =>
            prev.map((r) =>
              r.referred_user_id === submission.user_id
                ? {
                    ...r,
                    qualifying_approved_count: totalQualApproved,
                    gmail_approved_count:
                      subTaskType === 'gmail' ? r.gmail_approved_count + 1 : r.gmail_approved_count,
                  }
                : r
            )
          );
        }
      }

      setSubmissions(prev => prev.map(s => {
        if (s.id === submission.id) {
          let creds: any = {};
          try { creds = JSON.parse(s.credentials_json || '{}'); } catch(e){}
          return {
            ...s,
            status: 'Approved',
            price_at_submission: finalApproveAmount,
            credentials_json: JSON.stringify({ ...creds, proof_image: null })
          };
        }
        return s;
      }));
      setEditingSubAmounts((prev) => {
        if (!(submission.id in prev)) return prev;
        const copy = { ...prev };
        delete copy[submission.id];
        return copy;
      });
      showToast('Submission approved successfully!', 'success');
    } catch (e: any) {
      console.error('Error approving submission:', e.message);
      showToast('Error approving submission: ' + e.message, 'error');
    } finally {
      setActioningId(null);
    }
  };

  const handleRejectSubmission = async (submission: any) => {
    setActioningId(submission.id);
    try {
      if (submission.table_source === 'micro_job_submissions' || submission.table_source === 'daily_job_submissions') {
        const { data: checkSub } = await supabase.from(submission.table_source).select('status').eq('id', submission.id).single();
        if (checkSub?.status !== 'Pending') {
          throw new Error('This submission was already processed or is no longer pending.');
        }

        let { error } = await supabase
          .from(submission.table_source)
          .update({ status: 'Rejected', proof_image: null })
          .eq('id', submission.id)
          .eq('status', 'Pending');

        if (error && error.message.includes('proof_image')) {
          const { error: fbErr } = await supabase.from(submission.table_source).update({ status: 'Rejected' }).eq('id', submission.id).eq('status', 'Pending');
          if (fbErr) throw fbErr;
        } else if (error) {
          throw error;
        }
      } else {
        const { error } = await supabase
          .from(submission.table_source || 'submissions')
          .update({ status: 'Rejected' })
          .eq('id', submission.id)
          .eq('status', 'Pending');

        if (error) throw new Error(error.message);
      }

      // DYNAMIC ADMIN-CONTROLLED REFERRAL EXPIRATION:
      // Only expires Pending referral if expire_condition_enabled is ON and rejected count reaches threshold.
      try {
        const rejTaskType = resolveSubmissionReferralTaskType(submission.table_source, submission.type);
        const latestRefRules = await loadReferralRulesConfig();
        setReferralRulesConfig(latestRefRules);

        if (
          latestRefRules.expire_condition_enabled &&
          rejTaskType &&
          latestRefRules.allowed_expire_tasks.includes(rejTaskType)
        ) {
          const totalQualRejected = await countUserQualifyingSubmissions(
            submission.user_id,
            latestRefRules.allowed_expire_tasks,
            'rejected'
          );

          if (totalQualRejected >= latestRefRules.max_rejected_count) {
            await supabase
              .from('referrals')
              .update({ status: 'Expired' })
              .eq('referred_user_id', submission.user_id)
              .in('status', ['Pending', 'pending']);

            setReferralsList((prev) =>
              prev.map((r) =>
                r.referred_user_id === submission.user_id &&
                normalizeReferralCategory(r.status) === 'Pending'
                  ? { ...r, status: 'Expired', qualifying_rejected_count: totalQualRejected }
                  : r.referred_user_id === submission.user_id
                  ? { ...r, qualifying_rejected_count: totalQualRejected }
                  : r
              )
            );
          } else {
            setReferralsList((prev) =>
              prev.map((r) =>
                r.referred_user_id === submission.user_id
                  ? { ...r, qualifying_rejected_count: totalQualRejected }
                  : r
              )
            );
          }
        }
      } catch (refExpErr) {
        console.warn('Referral expire check warning:', refExpErr);
      }

      setSubmissions(prev => prev.map(s => {
        if (s.id === submission.id) {
          let creds: any = {};
          try { creds = JSON.parse(s.credentials_json || '{}'); } catch(e){}
          return {
            ...s,
            status: 'Rejected',
            credentials_json: JSON.stringify({ ...creds, proof_image: null })
          };
        }
        return s;
      }));
      showToast('Submission rejected successfully!', 'success');

      // Auto-Ban Logic (Admin Controlled)
      try {
        const latestAutoBan = await loadAutoBanConfig();
        setAutoBanConfig(latestAutoBan);

        if (latestAutoBan.enabled) {
          const getCounts = async (table: string) => {
            const { data } = await supabase
              .from(table)
              .select('status')
              .eq('user_id', submission.user_id)
              .in('status', ['Approved', 'Rejected']);
            return data || [];
          };

          const [s1, s2, s3] = await Promise.all([
            getCounts('submissions'),
            getCounts('micro_job_submissions'),
            getCounts('daily_job_submissions')
          ]);

          const allUserSubs = [...s1, ...s2, ...s3];
          const approvedCount = allUserSubs.filter(s => s.status === 'Approved').length;
          const rejectedCount = allUserSubs.filter(s => s.status === 'Rejected').length;
          const totalReviewed = approvedCount + rejectedCount;

          if (totalReviewed >= latestAutoBan.min_reviewed_count) {
            const successRate = (approvedCount / totalReviewed) * 100;
            if (successRate < latestAutoBan.min_success_rate) {
              // Admin accounts are strictly immune to auto-suspension even if success rate drops
              let targetUser = usersData.find(u => u.id === submission.user_id) || submission.user;
              const { data: freshProfile } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', submission.user_id)
                .single();
              if (freshProfile) targetUser = freshProfile;

              if (isAdminRecord(targetUser)) {
                return;
              }

              const { error: banError } = await supabase
                .from('profiles')
                .update({ is_blocked: true })
                .eq('id', submission.user_id);

              if (!banError) {
                setUsersData(prev => prev.map(u => u.id === submission.user_id ? { ...u, is_blocked: true } : u));

                sendTelegramMessage(
                  `🚨 <b>Account Auto-Suspended!</b>\n\n` +
                  `👤 <b>Name:</b> ${escapeTelegramHtml(targetUser?.full_name || 'N/A')}\n` +
                  `📧 <b>Email:</b> ${escapeTelegramHtml(targetUser?.email || 'N/A')}\n` +
                  `🆔 <b>User ID:</b> <code>${escapeTelegramHtml(submission.user_id)}</code>\n` +
                  `🌐 <b>Last IP:</b> <code>${escapeTelegramHtml(targetUser?.last_ip || 'Unknown')}</code>\n` +
                  `📊 <b>Success Rate:</b> ${successRate.toFixed(1)}% (${approvedCount} Approved / ${rejectedCount} Rejected)\n` +
                  `⚠️ <b>Reason:</b> Auto-suspended (Success rate dropped below ${latestAutoBan.min_success_rate}%)\n` +
                  `🕒 <b>Time:</b> ${escapeTelegramHtml(formatBdTime())}`,
                  'account_suspended'
                );

                showToast(
                  `User auto-banned (Success rate ${successRate.toFixed(1)}% is below ${latestAutoBan.min_success_rate}%).`,
                  'error'
                );
              } else {
                console.error("Auto-ban failed:", banError);
              }
            }
          }
        }
      } catch (err) {
        console.error("Auto-ban error:", err);
      }
    } catch (e: any) {
      console.error('Error rejecting submission:', e.message);
      showToast('Error rejecting submission: ' + e.message, 'error');
    } finally {
      setActioningId(null);
    }
  };

  const handleApproveWithdrawal = async (id: string) => {
    const targetWithd = withdrawals.find((w) => w.id === id);
    if (targetWithd && normalizeWithdrawalStatus(targetWithd.status) !== 'Pending') {
      showToast('এই উইথড্র রিকোয়েস্টটি ইতিমধ্যে প্রসেস করা হয়েছে।', 'error');
      return;
    }

    setActioningId(id);
    try {
      // Try using the RPC first for safety and consistency
      const { data, error: rpcError } = await supabase.rpc('approve_withdrawal', {
        withdrawal_id: id,
      });

      if (!rpcError && data !== null && data !== false) {
        setWithdrawals((prev) => prev.map((w) => (w.id === id ? { ...w, status: 'approved' } : w)));
        showToast('Withdrawal request approved successfully!', 'success');
        return;
      }

      // Direct update fallback supporting lowercase ('paid'/'approved') and legacy capitalized ('Approved') schemas
      let appliedStatus = 'approved';
      let updateRes = await supabase
        .from('withdrawals')
        .update({ status: appliedStatus })
        .eq('id', id)
        .in('status', ['Pending', 'pending', 'PENDING'])
        .select('id, status')
        .maybeSingle();

      if (
        updateRes.error &&
        (updateRes.error.code === '23514' || updateRes.error.message?.toLowerCase().includes('check'))
      ) {
        appliedStatus = 'paid';
        updateRes = await supabase
          .from('withdrawals')
          .update({ status: appliedStatus })
          .eq('id', id)
          .in('status', ['Pending', 'pending', 'PENDING'])
          .select('id, status')
          .maybeSingle();
      }

      if (
        updateRes.error &&
        (updateRes.error.code === '23514' || updateRes.error.message?.toLowerCase().includes('check'))
      ) {
        appliedStatus = 'Approved';
        updateRes = await supabase
          .from('withdrawals')
          .update({ status: appliedStatus })
          .eq('id', id)
          .in('status', ['Pending', 'pending', 'PENDING'])
          .select('id, status')
          .maybeSingle();
      }

      if (updateRes.error) throw new Error(updateRes.error.message);
      if (!updateRes.data) {
        throw new Error('উইথড্র রিকোয়েস্টটি আর পেন্ডিং অবস্থায় নেই অথবা আপডেট করা যায়নি।');
      }

      setWithdrawals((prev) =>
        prev.map((w) =>
          w.id === id ? { ...w, status: updateRes.data?.status || appliedStatus } : w
        )
      );
      showToast('Withdrawal request approved successfully!', 'success');
    } catch (e: any) {
      console.error(e);
      showToast('Error approving withdrawal: ' + (e?.message || 'Unknown error'), 'error');
    } finally {
      setActioningId(null);
    }
  };

  const handleRejectWithdrawal = async (withd: any) => {
    if (normalizeWithdrawalStatus(withd.status) !== 'Pending') {
      showToast('এই উইথড্র রিকোয়েস্টটি ইতিমধ্যে প্রসেস করা হয়েছে।', 'error');
      return;
    }

    setActioningId(withd.id);
    try {
      // Try using the RPC first for safety and consistency (which refunds the balance)
      const { data, error: rpcError } = await supabase.rpc('reject_withdrawal', {
        withdrawal_id: withd.id,
        target_user_id: withd.user_id,
        refund_amount: Number(withd.amount),
      });

      if (!rpcError && data !== null && data !== false) {
        setWithdrawals((prev) =>
          prev.map((w) => (w.id === withd.id ? { ...w, status: 'rejected' } : w))
        );
        // Sync updated balance into Users list
        const { data: refreshedProf } = await supabase
          .from('profiles')
          .select('wallet_balance')
          .eq('id', withd.user_id)
          .maybeSingle();
        if (refreshedProf) {
          setUsersData((prev) =>
            prev.map((u) =>
              u.id === withd.user_id
                ? { ...u, wallet_balance: Number(refreshedProf.wallet_balance || 0) }
                : u
            )
          );
        }
        showToast('Withdrawal request rejected & balance refunded!', 'success');
        return;
      }

      // Direct update fallback supporting lowercase ('rejected') and legacy capitalized ('Rejected') schemas
      let appliedStatus = 'rejected';
      let updateRes = await supabase
        .from('withdrawals')
        .update({ status: appliedStatus })
        .eq('id', withd.id)
        .in('status', ['Pending', 'pending', 'PENDING'])
        .select('id, status')
        .maybeSingle();

      if (
        updateRes.error &&
        (updateRes.error.code === '23514' || updateRes.error.message?.toLowerCase().includes('check'))
      ) {
        appliedStatus = 'Rejected';
        updateRes = await supabase
          .from('withdrawals')
          .update({ status: appliedStatus })
          .eq('id', withd.id)
          .in('status', ['Pending', 'pending', 'PENDING'])
          .select('id, status')
          .maybeSingle();
      }

      if (updateRes.error) throw new Error(updateRes.error.message);
      if (!updateRes.data) {
        throw new Error('উইথড্র রিকোয়েস্টটি আর পেন্ডিং অবস্থায় নেই। রিফান্ড করা হয়নি।');
      }

      // Refund wallet_balance to profiles only after status transitioned cleanly
      const { data: userProfile, error: profErr } = await supabase
        .from('profiles')
        .select('wallet_balance')
        .eq('id', withd.user_id)
        .single();

      if (profErr) {
        throw new Error('উইথড্র রিজেক্ট হয়েছে, কিন্তু প্রোফাইল ব্যালেন্স রিফান্ড ব্যর্থ: ' + profErr.message);
      }

      if (userProfile) {
        const newBalance = Number(userProfile.wallet_balance || 0) + Number(withd.amount || 0);
        const { error: updateProfileError } = await supabase
          .from('profiles')
          .update({ wallet_balance: newBalance })
          .eq('id', withd.user_id);

        if (updateProfileError) {
          throw new Error('ব্যালেন্স রিফান্ড ব্যর্থ হয়েছে: ' + updateProfileError.message);
        }

        setUsersData((prev) =>
          prev.map((u) => (u.id === withd.user_id ? { ...u, wallet_balance: newBalance } : u))
        );
      }

      setWithdrawals((prev) =>
        prev.map((w) =>
          w.id === withd.id ? { ...w, status: updateRes.data?.status || appliedStatus } : w
        )
      );
      showToast('Withdrawal request rejected & balance refunded!', 'success');
    } catch (e: any) {
      console.error(e);
      showToast('Error rejecting withdrawal: ' + (e?.message || 'Unknown error'), 'error');
    } finally {
      setActioningId(null);
    }
  };

  const handleToggleBlock = async (usr: any) => {
    if (isAdminRecord(usr)) {
      showToast('এডমিন একাউন্ট কখনো সাসপেন্ড করা যাবে না।', 'error');
      return;
    }

    const newStatus = !usr.is_blocked;
    const isUnblocking = usr.is_blocked && !newStatus;

    setActionLoading(true);
    try {
      let updatePayload: any = { is_blocked: newStatus };
      
      if (isUnblocking) {
         updatePayload.wallet_balance = Number(usr.wallet_balance || 0) - 20;
         updatePayload.show_recovery_modal = true;
      }

      const { error } = await supabase
        .from('profiles')
        .update(updatePayload)
        .eq('id', usr.id);

      if (!error) {
        setUsersData(usersData.map(u => u.id === usr.id ? { ...u, ...updatePayload } : u));

        if (newStatus) {
          sendTelegramMessage(
            `⛔ <b>Account Suspended (Manual)</b>\n\n` +
            `👤 <b>Name:</b> ${escapeTelegramHtml(usr.full_name || 'N/A')}\n` +
            `📧 <b>Email:</b> ${escapeTelegramHtml(usr.email || 'N/A')}\n` +
            `🆔 <b>User ID:</b> <code>${escapeTelegramHtml(usr.id)}</code>\n` +
            `🌐 <b>Last IP:</b> <code>${escapeTelegramHtml(usr.last_ip || 'Unknown')}</code>\n` +
            `💰 <b>Balance:</b> ৳${escapeTelegramHtml(usr.wallet_balance ?? 0)}\n` +
            `🛡️ <b>Action By:</b> ${escapeTelegramHtml(profile?.email || user?.email || 'Admin')}\n` +
            `🕒 <b>Time:</b> ${escapeTelegramHtml(formatBdTime())}`,
            'account_suspended'
          );
        } else if (isUnblocking) {
          sendTelegramMessage(
            `✅ <b>Account Recovered / Unblocked</b>\n\n` +
            `👤 <b>Name:</b> ${escapeTelegramHtml(usr.full_name || 'N/A')}\n` +
            `📧 <b>Email:</b> ${escapeTelegramHtml(usr.email || 'N/A')}\n` +
            `🆔 <b>User ID:</b> <code>${escapeTelegramHtml(usr.id)}</code>\n` +
            `🌐 <b>Last IP:</b> <code>${escapeTelegramHtml(usr.last_ip || 'Unknown')}</code>\n` +
            `💸 <b>Recovery Fee:</b> ৳20 deducted\n` +
            `💰 <b>New Balance:</b> ৳${escapeTelegramHtml(updatePayload.wallet_balance)}\n` +
            `🛡️ <b>Action By:</b> ${escapeTelegramHtml(profile?.email || user?.email || 'Admin')}\n` +
            `🕒 <b>Time:</b> ${escapeTelegramHtml(formatBdTime())}`,
            'account_recovered'
          );
        }

        showToast(newStatus ? 'User blocked successfully!' : 'User unblocked (৳20 recovery fee deducted)!', 'success');
      } else {
        showToast('Error updating status: ' + error.message, 'error');
      }
    } catch (err: any) {
      console.error(err);
      showToast('An unexpected error occurred.', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Map per-user referral counts (case-insensitive: completed/approved/active = Active; pending = Pending)
  const referralCountsByUser = React.useMemo(() => {
    const map: Record<string, { active: number; pending: number; expired: number; total: number }> = {};
    for (const r of referralsList) {
      const uid = r.referrer_id;
      if (!uid) continue;
      if (!map[uid]) {
        map[uid] = { active: 0, pending: 0, expired: 0, total: 0 };
      }
      const cat = normalizeReferralCategory(r.status);
      map[uid].total += 1;
      if (cat === 'Active') map[uid].active += 1;
      else if (cat === 'Pending') map[uid].pending += 1;
      else if (cat === 'Expired') map[uid].expired += 1;
    }
    return map;
  }, [referralsList]);

  const handleViewDetails = (usr: any) => {
    const userSubmissions = submissions.filter(s => s.user_id === usr.id);
    const userWithdrawals = withdrawals.filter(w => w.user_id === usr.id);
    const refStats = referralCountsByUser[usr.id] || { active: 0, pending: 0, expired: 0, total: 0 };
    
    // Calculate stats
    const totalSubmissions = userSubmissions.length;
    const approvedSubmissions = userSubmissions.filter(s => s.status === 'Approved').length;
    const rejectedSubmissions = userSubmissions.filter(s => s.status === 'Rejected').length;
    const reviewedCount = approvedSubmissions + rejectedSubmissions;
    const successRate =
      reviewedCount > 0 ? Number(((approvedSubmissions / reviewedCount) * 100).toFixed(1)) : null;
    const totalWithdrawals = userWithdrawals.length;
    const approvedWithdrawals = userWithdrawals.filter(
      (w) => normalizeWithdrawalStatus(w.status) === 'Approved'
    ).length;
    const totalWithdrawnAmount = userWithdrawals
      .filter((w) => normalizeWithdrawalStatus(w.status) === 'Approved')
      .reduce((sum, w) => sum + Number(w.amount), 0);

    setViewingUserDetails({
      ...usr,
      totalSubmissions,
      approvedSubmissions,
      rejectedSubmissions,
      successRate,
      totalWithdrawals,
      approvedWithdrawals,
      totalWithdrawnAmount,
      activeReferrals: refStats.active,
      pendingReferrals: refStats.pending,
      totalReferrals: refStats.total,
      createdAt: usr.created_at
    });
  };

  const handleSaveBalance = async () => {
    if (!editingUser) return;
    setActionLoading(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ wallet_balance: Number(editBalanceValue) })
        .eq('id', editingUser.id);
      if (!error) {
        setUsersData(usersData.map(u => u.id === editingUser.id ? { ...u, wallet_balance: Number(editBalanceValue) } : u));
        showToast('Wallet balance updated successfully!', 'success');
        setEditingUser(null);
      } else {
        showToast('Failed to update balance: ' + error.message, 'error');
      }
    } catch (err: any) {
      console.error(err);
      showToast('An unexpected error occurred.', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Reset page when search, filter, sort, or page size changes
  useEffect(() => {
    setUserPage(1);
  }, [userSearchQuery, userSortBy, userStatusFilter, userPresenceFilter, userPageSize]);

  // Live online / recent activity (within 1 hour) counts
  const presenceStats = React.useMemo(() => {
    let online = 0;
    let recent = 0;
    for (const u of usersData) {
      const p = getUserPresence(u.last_seen_at, presenceNow);
      if (p.status === 'online') {
        online += 1;
        recent += 1;
      } else if (p.status === 'recent') {
        recent += 1;
      }
    }
    return { online, recent };
  }, [usersData, presenceNow]);

  // Filtered and sorted users
  const processedUsers = React.useMemo(() => {
    let list = [...usersData];

    // Status filter
    if (userStatusFilter === 'active') {
      list = list.filter(u => !u.is_blocked);
    } else if (userStatusFilter === 'blocked') {
      list = list.filter(u => u.is_blocked);
    }

    // Presence filter (Online now / Recent Activity within 1 hour)
    if (userPresenceFilter === 'online') {
      list = list.filter(u => getUserPresence(u.last_seen_at, presenceNow).status === 'online');
    } else if (userPresenceFilter === 'recent') {
      list = list.filter(u => getUserPresence(u.last_seen_at, presenceNow).status !== 'offline');
    }

    // Search query across email, full_name, phone_number, telegram_username, last_ip, and id
    if (userSearchQuery.trim()) {
      const q = userSearchQuery.toLowerCase().trim();
      list = list.filter(usr => {
        const email = (usr.email || '').toLowerCase();
        const name = (usr.full_name || '').toLowerCase();
        const phone = (usr.phone_number || '').toLowerCase();
        const tgUser = (usr.telegram_username || '').toLowerCase();
        const ip = (usr.last_ip || '').toLowerCase();
        const id = (usr.id || '').toLowerCase();
        return email.includes(q) || name.includes(q) || phone.includes(q) || tgUser.includes(q) || ip.includes(q) || id.includes(q);
      });
    }

    // Sorting
    list.sort((a, b) => {
      if (
        userSortBy === 'recently_active' ||
        ((userPresenceFilter === 'online' || userPresenceFilter === 'recent') && userSortBy === 'newest')
      ) {
        const aSeen = a.last_seen_at ? new Date(a.last_seen_at).getTime() : 0;
        const bSeen = b.last_seen_at ? new Date(b.last_seen_at).getTime() : 0;
        if (bSeen !== aSeen) return bSeen - aSeen;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      } else if (userSortBy === 'balance_high') {
        return (Number(b.wallet_balance) || 0) - (Number(a.wallet_balance) || 0);
      } else if (userSortBy === 'balance_low') {
        return (Number(a.wallet_balance) || 0) - (Number(b.wallet_balance) || 0);
      } else if (userSortBy === 'jobs_high') {
        const aJobs = submissions.filter(s => s.status === 'Approved' && s.user_id === a.id).length;
        const bJobs = submissions.filter(s => s.status === 'Approved' && s.user_id === b.id).length;
        return bJobs - aJobs;
      } else if (userSortBy === 'referrals_high') {
        const aRefs = referralCountsByUser[a.id]?.active || 0;
        const bRefs = referralCountsByUser[b.id]?.active || 0;
        if (bRefs !== aRefs) return bRefs - aRefs;
        return (referralCountsByUser[b.id]?.pending || 0) - (referralCountsByUser[a.id]?.pending || 0);
      } else if (userSortBy === 'oldest') {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      } else if (userSortBy === 'blocked_first') {
        if (a.is_blocked === b.is_blocked) {
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        }
        return a.is_blocked ? -1 : 1;
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

    return list;
  }, [usersData, userStatusFilter, userPresenceFilter, presenceNow, userSearchQuery, userSortBy, submissions, referralCountsByUser]);

  const totalUsersCount = processedUsers.length;
  const isAllPages = userPageSize >= 999999;
  const totalPages = isAllPages ? 1 : Math.max(1, Math.ceil(totalUsersCount / userPageSize));
  const currentPage = Math.min(Math.max(1, userPage), totalPages);

  const paginatedUsers = React.useMemo(() => {
    if (isAllPages) return processedUsers;
    const startIndex = (currentPage - 1) * userPageSize;
    return processedUsers.slice(startIndex, startIndex + userPageSize);
  }, [processedUsers, currentPage, userPageSize, isAllPages]);

  if (!isAdmin) {
    return <Navigate to="/" replace />;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-400">
        <Loader2 className="w-12 h-12 animate-spin text-indigo-500 mb-4" />
        <p className="font-medium animate-pulse">Loading Admin Data...</p>
      </div>
    );
  }

  const pendingSubmissionsCount = submissions.filter(s => s.status === 'Pending').length;



    const filteredSubmissions = submissions
    .filter(s => s.status === submissionsTab)
    .filter(s => {
      if (submissionFilterCategory !== 'All') {
        if (s.type.toLowerCase() !== submissionFilterCategory.toLowerCase()) return false;
      }
      if (submissionSearchQuery) {
        const query = submissionSearchQuery.toLowerCase();
        const email = (s.user?.email || '').toLowerCase();
        let dataStr = '';
        try {
           const parsed = typeof s.credentials_json === 'string' ? JSON.parse(s.credentials_json) : s.credentials_json;
           dataStr = Object.values(parsed || {}).join(' ').toLowerCase();
        } catch(e) {
           dataStr = String(s.credentials_json || '').toLowerCase();
        }
        return email.includes(query) || dataStr.includes(query);
      }
      return true;
    });

  const copyTextSafely = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
  };

  const parseSubmissionFields = (sub: any) => {
    let parsed: any = {};
    try {
      parsed = typeof sub.credentials_json === 'string'
        ? JSON.parse(sub.credentials_json)
        : (sub.credentials_json || {});
    } catch {
      parsed = {};
    }
    const type = String(sub.type || '').toLowerCase();

    if (type === 'gmail') {
      const address = String(parsed.email || parsed.emailPhone || parsed.identifier || '').trim();
      const password = String(parsed.password || '').trim();
      return { type, primary: address, secondary: password, extra: '' };
    }

    if (type === 'facebook') {
      const userId = String(parsed.fbUid || parsed.identifier || parsed.emailPhone || '').trim();
      const password = String(parsed.password || parsed.fbPassword || '').trim();
      const cookies = String(parsed.cookies || parsed.twoFAKey || parsed.fb2FA || '').trim();
      return { type, primary: userId, secondary: password, extra: cookies };
    }

    if (type === 'instagram') {
      const username = String(parsed.identifier || parsed.igUid || parsed.username || '').trim();
      const password = String(parsed.password || parsed.igPassword || '').trim();
      const twoFA = String(parsed.twoFAKey || parsed.ig2FA || '').trim();
      return { type, primary: username, secondary: password, extra: twoFA };
    }

    const title = String(parsed.job_title || '').trim();
    const proof = String(parsed.proof || '').trim();
    return { type, primary: proof || title, secondary: proof && title ? title : '', extra: '' };
  };

  const handleCopyEmails = async () => {
    const linesToCopy = filteredSubmissions.map(sub => {
      const { type, primary, secondary, extra } = parseSubmissionFields(sub);
      if (type === 'gmail') return [primary, secondary].filter(Boolean).join(' | ');
      if (type === 'facebook' || type === 'instagram') return [primary, secondary, extra].filter(Boolean).join(' | ');
      return [secondary, primary].filter(Boolean).join(' | ');
    }).filter(Boolean).join('\n');

    if (!linesToCopy) {
      showToast('কপি করার মতো কোনো তথ্য পাওয়া যায়নি', 'error');
      return;
    }

    await copyTextSafely(linesToCopy);
    setCopiedEmails(true);
    setTimeout(() => setCopiedEmails(false), 2000);
  };

  const handleCopyAddressesOnly = async () => {
    const addresses = filteredSubmissions
      .map(sub => parseSubmissionFields(sub).primary)
      .filter(Boolean)
      .join('\n');

    if (!addresses) {
      showToast('কপি করার মতো কোনো এড্রেস পাওয়া যায়নি', 'error');
      return;
    }

    await copyTextSafely(addresses);
    setCopiedAddressesOnly(true);
    setTimeout(() => setCopiedAddressesOnly(false), 2000);
  };

  const buildSheetPayload = (includeHeaders = sheetIncludeHeaders) => {
    const parsedRows = filteredSubmissions
      .map(sub => parseSubmissionFields(sub))
      .filter(item => item.primary || item.secondary || item.extra);

    const uniqueTypes = Array.from(new Set(parsedRows.map(r => r.type)));
    const onlyType = uniqueTypes.length === 1 ? uniqueTypes[0] : 'mixed';

    let headers: string[] = [];
    let rows: string[][] = [];

    if (onlyType === 'gmail') {
      headers = ['Gmail Address', 'Password'];
      rows = parsedRows.map(r => [r.primary, r.secondary]);
    } else if (onlyType === 'facebook') {
      headers = ['User ID (UID)', 'Password', 'Cookies'];
      rows = parsedRows.map(r => [r.primary, r.secondary, r.extra]);
    } else if (onlyType === 'instagram') {
      headers = ['Username', 'Password', '2FA Key'];
      rows = parsedRows.map(r => [r.primary, r.secondary, r.extra]);
    } else {
      headers = ['Platform', 'Address / ID / Username', 'Password / Info', 'Cookies / 2FA'];
      rows = parsedRows.map(r => [r.type.toUpperCase(), r.primary, r.secondary, r.extra]);
    }

    const sanitizeCell = (val: string) => val.replace(/[\r\n\t]+/g, ' ').trim();
    const escapeCsv = (val: string) => {
      const cleaned = val.replace(/\r?\n/g, ' ');
      return `"${cleaned.replace(/"/g, '""')}"`;
    };

    const tableRows = includeHeaders ? [headers, ...rows] : rows;
    const tsv = tableRows.map(row => row.map(sanitizeCell).join('\t')).join('\n');
    const csv = '\uFEFF' + [headers, ...rows].map(row => row.map(escapeCsv).join(',')).join('\n');

    return { headers, rows, tsv, csv, onlyType };
  };

  const handleMakeSheet = () => {
    const sheet = buildSheetPayload();
    if (sheet.rows.length === 0) {
      showToast('সিড তৈরি করার মতো কোনো সাবমিশন পাওয়া যায়নি', 'error');
      return;
    }
    setShowSheetModal(true);
  };

  const handleCopySheet = async () => {
    const sheet = buildSheetPayload();
    if (sheet.rows.length === 0) {
      showToast('কপি করার মতো কোনো সিড ডাটা নেই', 'error');
      return;
    }
    await copyTextSafely(sheet.tsv);
    setCopiedSheet(true);
    showToast('সিড কপি হয়েছে! Google Sheet-এ Paste করুন', 'success');
    setTimeout(() => setCopiedSheet(false), 2500);
  };

  const handleDownloadCsv = () => {
    const sheet = buildSheetPayload(true);
    if (sheet.rows.length === 0) {
      showToast('ডাউনলোড করার মতো কোনো ডাটা নেই', 'error');
      return;
    }
    const blob = new Blob([sheet.csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateTag = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.setAttribute('download', `${sheet.onlyType}-sheet-${dateTag}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('CSV ফাইল ডাউনলোড হয়েছে!', 'success');
  };

  const pendingWithdrawalsCount = withdrawals.filter(
    (w) => normalizeWithdrawalStatus(w.status) === 'Pending'
  ).length;
  const approvedWithdrawalsCount = withdrawals.filter(
    (w) => normalizeWithdrawalStatus(w.status) === 'Approved'
  ).length;
  const rejectedWithdrawalsCount = withdrawals.filter(
    (w) => normalizeWithdrawalStatus(w.status) === 'Rejected'
  ).length;
  const pendingDepositsCount = deposits.filter(d => d.status === 'Pending').length;
  const pendingVerificationFeesCount = verificationFeeRequests.filter(v => v.status === 'Pending').length;
  const pendingReferralsCount = referralsList.filter(r => normalizeReferralCategory(r.status) === 'Pending').length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 font-sans pb-20">
      {/* Header */}
      <div className="bg-slate-900 border-b border-slate-800 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-3">
              <img
                src="/assets/aistudio/Screenshot_2026-11-14-07-47-39-96_40deb401b9ffe8e1df2f1cc5ba480b12_9ab8eee9.jpg"
                alt="Task Top Marketing Logo"
                className="w-9 h-9 rounded-xl object-cover border border-amber-400/30 shadow shrink-0"
              />
              <h1 className="text-xl font-bold text-white tracking-tight">Admin Dashboard</h1>
            </div>
            <div className="flex items-center gap-2 sm:gap-3">
              <PanelModeSwitch variant="admin-header" />
              <button
                type="button"
                onClick={() => logout()}
                title="Logout"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-500/15 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/30 text-xs font-bold transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          </div>
        </div>
        
        {/* Tabs */}
        <div className="flex overflow-x-auto border-t border-slate-800 scrollbar-hide">
          <button onClick={() => setActiveTab('settings')} className={`flex-1 py-4 px-6 text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap transition border-b-2 ${activeTab === 'settings' ? 'border-indigo-500 text-indigo-400 bg-indigo-500/5' : 'border-transparent text-slate-400 hover:text-slate-300 hover:bg-slate-800/50'}`}>
            <Settings className="w-4 h-4" /> System Settings
          </button>
          <button onClick={() => setActiveTab('submissions')} className={`flex-1 py-4 px-6 text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap transition border-b-2 ${activeTab === 'submissions' ? 'border-indigo-500 text-indigo-400 bg-indigo-500/5' : 'border-transparent text-slate-400 hover:text-slate-300 hover:bg-slate-800/50'}`}>
            <Layers className="w-4 h-4" /> System Submissions
            {pendingSubmissionsCount > 0 && <span className="bg-rose-500 text-white text-[10px] px-2 py-0.5 rounded-full">{pendingSubmissionsCount}</span>}
          </button>
          <button onClick={() => setActiveTab('withdrawals')} className={`flex-1 py-4 px-6 text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap transition border-b-2 ${activeTab === 'withdrawals' ? 'border-indigo-500 text-indigo-400 bg-indigo-500/5' : 'border-transparent text-slate-400 hover:text-slate-300 hover:bg-slate-800/50'}`}>
            <CreditCard className="w-4 h-4" /> Withdrawal Requests
            {pendingWithdrawalsCount > 0 && <span className="bg-rose-500 text-white text-[10px] px-2 py-0.5 rounded-full">{pendingWithdrawalsCount}</span>}
          </button>
          <button onClick={() => setActiveTab('deposits')} className={`flex-1 py-4 px-6 text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap transition border-b-2 ${activeTab === 'deposits' ? 'border-cyan-500 text-cyan-400 bg-cyan-500/5' : 'border-transparent text-slate-400 hover:text-slate-300 hover:bg-slate-800/50'}`}>
            <Wallet className="w-4 h-4" /> Deposits
            {pendingDepositsCount > 0 && <span className="bg-cyan-500 text-white text-[10px] px-2 py-0.5 rounded-full">{pendingDepositsCount}</span>}
          </button>
          <button onClick={() => setActiveTab('verification_fee')} className={`flex-1 py-4 px-6 text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap transition border-b-2 ${activeTab === 'verification_fee' ? 'border-violet-500 text-violet-400 bg-violet-500/5' : 'border-transparent text-slate-400 hover:text-slate-300 hover:bg-slate-800/50'}`}>
            <ShieldCheck className="w-4 h-4" /> Add Fee (এড ফি)
            {pendingVerificationFeesCount > 0 && <span className="bg-violet-500 text-white text-[10px] px-2 py-0.5 rounded-full">{pendingVerificationFeesCount}</span>}
          </button>
          <button onClick={() => setActiveTab('referrals')} className={`flex-1 py-4 px-6 text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap transition border-b-2 ${activeTab === 'referrals' ? 'border-emerald-500 text-emerald-400 bg-emerald-500/5' : 'border-transparent text-slate-400 hover:text-slate-300 hover:bg-slate-800/50'}`}>
            <Users className="w-4 h-4" /> Referrals
            {pendingReferralsCount > 0 && <span className="bg-emerald-500 text-white text-[10px] px-2 py-0.5 rounded-full">{pendingReferralsCount}</span>}
          </button>
          <button onClick={() => setActiveTab('users')} className={`flex-1 py-4 px-6 text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap transition border-b-2 ${activeTab === 'users' ? 'border-indigo-500 text-indigo-400 bg-indigo-500/5' : 'border-transparent text-slate-400 hover:text-slate-300 hover:bg-slate-800/50'}`}>
            <Shield className="w-4 h-4" /> User Management
          </button>
          <button onClick={() => setActiveTab('micro_jobs')} className={`flex-1 py-4 px-6 text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap transition border-b-2 ${activeTab === 'micro_jobs' ? 'border-indigo-500 text-indigo-400 bg-indigo-500/5' : 'border-transparent text-slate-400 hover:text-slate-300 hover:bg-slate-800/50'}`}>
            <Check className="w-4 h-4" /> Micro Jobs
          </button>
          
          <button onClick={() => setActiveTab('daily_jobs')} className={`flex-1 py-4 px-6 text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap transition border-b-2 ${activeTab === 'daily_jobs' ? 'border-amber-500 text-amber-400 bg-amber-500/5' : 'border-transparent text-slate-400 hover:text-slate-300 hover:bg-slate-800/50'}`}>
            <Calendar className="w-4 h-4" /> Daily Jobs
          </button>
          <button onClick={() => setActiveTab('targets_spin')} className={`flex-1 py-4 px-6 text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap transition border-b-2 ${activeTab === 'targets_spin' ? 'border-emerald-500 text-emerald-400 bg-emerald-500/5' : 'border-transparent text-slate-400 hover:text-slate-300 hover:bg-slate-800/50'}`}>
            <Target className="w-4 h-4" /> Targets & Spin
          </button>
          <button onClick={() => setActiveTab('gift_codes')} className={`flex-1 py-4 px-6 text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap transition border-b-2 ${activeTab === 'gift_codes' ? 'border-indigo-500 text-indigo-400 bg-indigo-500/5' : 'border-transparent text-slate-400 hover:text-slate-300 hover:bg-slate-800/50'}`}>
            <Gift className="w-4 h-4" /> Gift Codes
          </button>
          <button onClick={() => setActiveTab('page_rules')} className={`flex-1 py-4 px-6 text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap transition border-b-2 ${activeTab === 'page_rules' ? 'border-indigo-500 text-indigo-400 bg-indigo-500/5' : 'border-transparent text-slate-400 hover:text-slate-300 hover:bg-slate-800/50'}`}>
            <FileText className="w-4 h-4" /> Page Rules
          </button>
          <button onClick={() => setActiveTab('telegram')} className={`flex-1 py-4 px-6 text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap transition border-b-2 ${activeTab === 'telegram' ? 'border-sky-500 text-sky-400 bg-sky-500/5' : 'border-transparent text-slate-400 hover:text-slate-300 hover:bg-slate-800/50'}`}>
            <Send className="w-4 h-4" /> Telegram Bot
          </button>
          <button onClick={() => setActiveTab('mandatory_channels')} className={`flex-1 py-4 px-6 text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap transition border-b-2 ${activeTab === 'mandatory_channels' ? 'border-emerald-500 text-emerald-400 bg-emerald-500/5' : 'border-transparent text-slate-400 hover:text-slate-300 hover:bg-slate-800/50'}`}>
            <Radio className="w-4 h-4" /> Mandatory Channels
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* Tab 1: System Settings */}
        {activeTab === 'settings' && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl">
              <h2 className="text-xl font-bold text-white mb-6 flex items-center gap-2 border-b border-slate-800 pb-4">
                <Settings className="w-5 h-5 text-indigo-400" />
                System Configurations
              </h2>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                {/* Banner Management */}
                <div className="md:col-span-2 bg-slate-950/50 p-5 rounded-xl border border-slate-800">
                  <label className="block text-sm font-bold text-slate-300 mb-2 flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-indigo-400" /> Banner Image (ব্যানার ইমেজ)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center">
                    <div className="flex-1 w-full relative">
                      <input 
                        type="file" 
                        accept="image/*"
                        onChange={handleFileUpload}
                        disabled={uploadingImage}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" 
                      />
                      <div className="bg-slate-900 border-2 border-dashed border-slate-700 hover:border-indigo-500 px-4 py-3 rounded-xl w-full text-sm text-slate-400 flex justify-center items-center gap-2 transition cursor-pointer">
                        {uploadingImage ? <Loader2 className="w-4 h-4 animate-spin text-indigo-400" /> : <ImageIcon className="w-4 h-4" />}
                        {uploadingImage ? 'Uploading...' : 'Tap to select an image from gallery'}
                      </div>
                    </div>
                  </div>
                  {settings?.banner_url && (
                    <div className="mt-4 relative rounded-xl overflow-hidden border border-slate-800 max-h-48 group">
                      <img src={settings.banner_url} alt="Banner Preview" className="w-full object-cover object-center" referrerPolicy="no-referrer" />
                    </div>
                  )}
                </div>
                
                {/* Notice Management */}
                <div className="md:col-span-2">
                  <label className="block text-sm font-bold text-slate-300 mb-1.5">Scrolling Notice (স্ক্রলিং নোটিশ)</label>
                  <input type="text" placeholder="ব্যবহারকারীদের জন্য গুরুত্বপূর্ণ নোটিশ..." className="bg-slate-950 border border-slate-800 px-4 py-3 rounded-xl w-full focus:border-indigo-500 outline-none text-sm text-slate-200 transition" value={settings?.scrolling_notice || ''} onChange={e => handleSettingsChange('scrolling_notice', e.target.value)} />
                </div>

                {/* Telegram Links */}
                <div>
                  <label className="block text-sm font-bold text-slate-300 mb-1.5">Telegram Support Link</label>
                  <input type="text" placeholder="https://t.me/support" className="bg-slate-950 border border-slate-800 px-4 py-3 rounded-xl w-full focus:border-blue-500 outline-none text-sm text-slate-200 transition" value={settings?.telegram_support_link || ''} onChange={e => handleSettingsChange('telegram_support_link', e.target.value)} />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-300 mb-1.5">Telegram Channel Link</label>
                  <input type="text" placeholder="https://t.me/channel" className="bg-slate-950 border border-slate-800 px-4 py-3 rounded-xl w-full focus:border-blue-500 outline-none text-sm text-slate-200 transition" value={settings?.telegram_channel_link || ''} onChange={e => handleSettingsChange('telegram_channel_link', e.target.value)} />
                </div>

                {/* Withdraw / Referral Options */}
                <div>
                  <label className="block text-sm font-bold text-slate-300 mb-1.5">Referral Bonus (৳)</label>
                  <input type="number" className="bg-slate-950 border border-slate-800 px-4 py-3 rounded-xl w-full focus:border-indigo-500 outline-none text-sm text-slate-200 transition" value={settings?.referral_bonus || 0} onChange={e => handleSettingsChange('referral_bonus', e.target.value)} />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-300 mb-1.5">
                    Required Gmail Approvals for Referral (রেফার এক্টিভ হতে কয়টি জিমেইল)
                  </label>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    className="bg-slate-950 border border-slate-800 px-4 py-3 rounded-xl w-full focus:border-emerald-500 outline-none text-sm text-slate-200 transition"
                    value={settings?.referral_required_gmail_count ?? 1}
                    onChange={e => handleSettingsChange('referral_required_gmail_count', e.target.value)}
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    শুধুমাত্র এই সংখ্যক জিমেইল (Gmail) কাজ এপ্রুভ হলেই পেন্ডিং রেফার এক্টিভ হবে (FB/IG/Micro/Daily জবে হবে না)।
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-300 mb-1.5">Referral Domain</label>
                  <input type="text" className="bg-slate-950 border border-slate-800 px-4 py-3 rounded-xl w-full focus:border-indigo-500 outline-none text-sm text-slate-200 transition" value={settings?.referral_domain || ''} onChange={e => handleSettingsChange('referral_domain', e.target.value)} />
                </div>

                {/* Task Status Toggles */}
                <div className="md:col-span-2 lg:col-span-3 bg-slate-950/50 p-5 rounded-xl border border-slate-800">
                  <label className="block text-sm font-bold text-slate-300 mb-4 border-b border-slate-800 pb-2">Task Status Controls (টাস্ক চালু/বন্ধ করুন)</label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                    {/* Gmail Toggle */}
                    <div className="flex items-center justify-between bg-slate-900 p-4 rounded-xl border border-slate-800">
                      <div>
                        <p className="text-sm font-bold text-rose-400">Gmail Sell</p>
                        <p className="text-[10px] text-slate-500">{settings?.gmail_status !== false ? 'Active' : 'Closed'}</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input type="checkbox" className="sr-only peer" checked={settings?.gmail_status !== false} onChange={e => handleSettingsChange('gmail_status', e.target.checked)} />
                        <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
                      </label>
                    </div>
                    {/* FB Toggle */}
                    <div className="flex items-center justify-between bg-slate-900 p-4 rounded-xl border border-slate-800">
                      <div>
                        <p className="text-sm font-bold text-blue-400">Facebook Sell</p>
                        <p className="text-[10px] text-slate-500">{settings?.fb_status !== false ? 'Active' : 'Closed'}</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input type="checkbox" className="sr-only peer" checked={settings?.fb_status !== false} onChange={e => handleSettingsChange('fb_status', e.target.checked)} />
                        <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
                      </label>
                    </div>
                    {/* IG Toggle */}
                    <div className="flex items-center justify-between bg-slate-900 p-4 rounded-xl border border-slate-800">
                      <div>
                        <p className="text-sm font-bold text-pink-400">Instagram Sell</p>
                        <p className="text-[10px] text-slate-500">{settings?.ig_status !== false ? 'Active' : 'Closed'}</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input type="checkbox" className="sr-only peer" checked={settings?.ig_status !== false} onChange={e => handleSettingsChange('ig_status', e.target.checked)} />
                        <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
                      </label>
                    </div>
                  </div>
                </div>

                {/* Account Pricing */}
                <div className="bg-slate-950/50 p-5 rounded-xl border border-slate-800">
                  <label className="block text-sm font-bold text-red-400 mb-3 border-b border-slate-800 pb-2">Gmail Settings</label>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 mb-1">Sell Price (৳)</label>
                      <input type="number" className="bg-slate-900 border border-slate-800 px-3 py-2 rounded-lg w-full focus:border-red-500 outline-none text-sm" value={settings?.gmail_price || 0} onChange={e => handleSettingsChange('gmail_price', e.target.value)} />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 mb-1">Target Password</label>
                      <input type="text" className="bg-slate-900 border border-slate-800 px-3 py-2 rounded-lg w-full focus:border-red-500 outline-none text-sm font-mono" value={settings?.gmail_password || ''} onChange={e => handleSettingsChange('gmail_password', e.target.value)} />
                    </div>
                  </div>
                </div>

                <div className="bg-slate-950/50 p-5 rounded-xl border border-slate-800">
                  <label className="block text-sm font-bold text-blue-400 mb-3 border-b border-slate-800 pb-2">Facebook Settings</label>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 mb-1">Sell Price (৳)</label>
                      <input type="number" className="bg-slate-900 border border-slate-800 px-3 py-2 rounded-lg w-full focus:border-blue-500 outline-none text-sm" value={settings?.fb_price || 0} onChange={e => handleSettingsChange('fb_price', e.target.value)} />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 mb-1">Target Password</label>
                      <input type="text" className="bg-slate-900 border border-slate-800 px-3 py-2 rounded-lg w-full focus:border-blue-500 outline-none text-sm font-mono" value={settings?.fb_password || ''} onChange={e => handleSettingsChange('fb_password', e.target.value)} />
                    </div>
                  </div>
                </div>
                
                <div className="bg-slate-950/50 p-5 rounded-xl border border-slate-800 md:col-span-2 lg:col-span-1">
                  <label className="block text-sm font-bold text-pink-400 mb-3 border-b border-slate-800 pb-2">Instagram Settings</label>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 mb-1">Sell Price (৳)</label>
                      <input type="number" className="bg-slate-900 border border-slate-800 px-3 py-2 rounded-lg w-full focus:border-pink-500 outline-none text-sm" value={settings?.ig_price || 0} onChange={e => handleSettingsChange('ig_price', e.target.value)} />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 mb-1">Target Password</label>
                      <input type="text" className="bg-slate-900 border border-slate-800 px-3 py-2 rounded-lg w-full focus:border-pink-500 outline-none text-sm font-mono" value={settings?.ig_password || ''} onChange={e => handleSettingsChange('ig_password', e.target.value)} />
                    </div>
                  </div>
                </div>

                {/* Withdraw Methods & Limits Control Panel */}
                <div className="md:col-span-2">
                  <WithdrawControlPanel
                    config={withdrawSettings}
                    onChange={setWithdrawSettings}
                    onSave={handleSaveWithdrawSettings}
                    saving={savingWithdrawSettings}
                  />
                </div>

                {/* Auto-Suspend & Success Rate Control Panel */}
                <div className="md:col-span-2 bg-slate-950/60 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <ShieldAlert className="w-5 h-5 text-rose-400" />
                        <h3 className="text-base sm:text-lg font-extrabold text-white">
                          অটো সাসপেন্ড ও সাকসেস রেট কন্ট্রোল (Auto-Ban Control)
                        </h3>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black border ${
                            autoBanConfig.enabled
                              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                              : 'bg-slate-800 text-slate-400 border-slate-700'
                          }`}
                        >
                          {autoBanConfig.enabled
                            ? `চালু (< ${autoBanConfig.min_success_rate}%)`
                            : 'বন্ধ (Auto-Ban OFF)'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">
                        সাকসেস রেট কত %-এর নিচে গেলে একাউন্ট অটো সাসপেন্ড হবে এবং অটো-ব্যান চালু বা বন্ধ রাখবেন কি না তা এখান থেকে নিয়ন্ত্রণ করুন।
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSaveAutoBanConfig(autoBanConfig)}
                      disabled={savingAutoBanConfig}
                      className="bg-rose-600 hover:bg-rose-500 text-white font-bold py-2.5 px-5 rounded-xl shadow-lg shadow-rose-600/20 transition flex items-center justify-center gap-2 text-xs sm:text-sm active:scale-95 disabled:opacity-50 shrink-0"
                    >
                      {savingAutoBanConfig ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                      {savingAutoBanConfig ? 'Saving...' : 'Save Auto-Ban'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* ON / OFF Toggle */}
                    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-black text-white">অটো সাসপেন্ড (Auto-Ban)</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          বন্ধ করলে সাকসেস রেট কমলেও অটো ব্যান হবে না।
                        </p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          className="sr-only peer"
                          checked={autoBanConfig.enabled}
                          onChange={(e) =>
                            setAutoBanConfig({ ...autoBanConfig, enabled: e.target.checked })
                          }
                        />
                        <div className="w-12 h-6 bg-slate-700 rounded-full peer peer-checked:after:translate-x-6 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-rose-500" />
                      </label>
                    </div>

                    {/* Min Success Rate Threshold */}
                    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2">
                      <label className="block text-xs font-bold text-slate-300">
                        ব্যান হওয়ার রেট (%) — এর কম হলে ব্যান
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={99}
                        step="0.01"
                        value={autoBanConfig.min_success_rate}
                        onChange={(e) =>
                          setAutoBanConfig({
                            ...autoBanConfig,
                            min_success_rate: Math.min(99, Math.max(1, Number(e.target.value) || 1)),
                          })
                        }
                        className="w-full bg-slate-950 border border-slate-800 focus:border-rose-500 rounded-lg px-3 py-2 text-sm font-black text-rose-300 outline-none"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {[20, 25, 33.33, 40, 50].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() =>
                              setAutoBanConfig({ ...autoBanConfig, min_success_rate: preset })
                            }
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black border transition ${
                              autoBanConfig.min_success_rate === preset
                                ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                                : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700'
                            }`}
                          >
                            {preset}%
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Min Reviewed Count */}
                    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2">
                      <label className="block text-xs font-bold text-slate-300">
                        ন্যূনতম রিভিউ কাজ (কত কাজের পর চেক হবে)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={500}
                        step={1}
                        value={autoBanConfig.min_reviewed_count}
                        onChange={(e) =>
                          setAutoBanConfig({
                            ...autoBanConfig,
                            min_reviewed_count: Math.max(1, Math.floor(Number(e.target.value) || 1)),
                          })
                        }
                        className="w-full bg-slate-950 border border-slate-800 focus:border-rose-500 rounded-lg px-3 py-2 text-sm font-black text-amber-300 outline-none"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {[1, 3, 5, 10, 20].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() =>
                              setAutoBanConfig({ ...autoBanConfig, min_reviewed_count: preset })
                            }
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black border transition ${
                              autoBanConfig.min_reviewed_count === preset
                                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700'
                            }`}
                          >
                            {preset} টি
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

              </div>

              <div className="flex justify-between items-center pt-6 border-t border-slate-800">
                <button
                  onClick={handleResetLeaderboard}
                  className="bg-amber-500/10 hover:bg-amber-500/20 text-amber-500 border border-amber-500/20 font-bold py-3 px-6 rounded-xl shadow-sm transition active:scale-95"
                >
                  Reset Leaderboard
                </button>
                <button
                  onClick={saveSettings}
                  disabled={saving}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 px-8 rounded-xl shadow-lg transition flex items-center gap-2 active:scale-95 disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Settings className="w-5 h-5" />}
                  {saving ? 'Saving...' : 'Save Settings'}
                </button>
              </div>

            </div>
          </div>
        )}

        

        {/* Tab 2: Submissions */}
        {activeTab === 'submissions' && (
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="flex gap-2 border-b border-slate-800 pb-4">
              <button onClick={() => setSubmissionsTab('Pending')} className={`px-4 py-2 rounded-xl text-xs font-bold transition ${submissionsTab === 'Pending' ? 'bg-indigo-500 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}>Pending</button>
              <button onClick={() => setSubmissionsTab('Approved')} className={`px-4 py-2 rounded-xl text-xs font-bold transition ${submissionsTab === 'Approved' ? 'bg-emerald-500 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}>Approved</button>
              <button onClick={() => setSubmissionsTab('Rejected')} className={`px-4 py-2 rounded-xl text-xs font-bold transition ${submissionsTab === 'Rejected' ? 'bg-rose-500 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}>Rejected</button>
            </div>
            
            <div className="flex flex-col gap-4 bg-slate-900/50 p-4 rounded-2xl border border-slate-800/50 mb-6">
              <div className="flex flex-col md:flex-row gap-4">
                <div className="flex-1">
                  <label className="block text-xs font-bold text-slate-500 mb-1.5 uppercase tracking-wider">Search by User Email or Submitted Data...</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <Search className="h-4 w-4 text-slate-500" />
                    </div>
                    <input
                      type="text"
                      value={submissionSearchQuery}
                      onChange={(e) => setSubmissionSearchQuery(e.target.value)}
                      placeholder="Search by Email or Proof..."
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-slate-200 text-sm focus:outline-none focus:border-indigo-500/50 transition-colors placeholder:text-slate-600"
                    />
                  </div>
                </div>
                <div className="w-full md:w-auto">
                  <label className="block text-xs font-bold text-slate-500 mb-1.5 uppercase tracking-wider">Category Filter</label>
                  <div className="flex flex-wrap gap-1.5">
                    {['All', 'Gmail', 'Facebook', 'Instagram', 'Microjob', 'Dailyjob'].map(cat => (
                      <button
                        key={cat}
                        onClick={() => setSubmissionFilterCategory(cat)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all border ${
                          submissionFilterCategory === cat 
                            ? 'bg-slate-700/80 text-white border-slate-600 shadow-sm' 
                            : 'bg-slate-900/80 text-slate-400 border-slate-800 hover:bg-slate-800 hover:text-slate-300'
                        }`}
                      >
                        {cat === 'Dailyjob' ? 'Daily Job' : cat}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800/70">
                <button
                  onClick={handleCopyEmails}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-2 px-3.5 rounded-xl transition flex items-center justify-center gap-1.5 text-xs sm:text-sm"
                >
                  <Copy className="w-4 h-4" />
                  {copiedEmails ? 'Copied! (কপি হয়েছে)' : 'Copy All (এক ক্লিকে সব কপি)'}
                </button>
                <button
                  onClick={handleCopyAddressesOnly}
                  className="bg-sky-600/20 hover:bg-sky-600 text-sky-300 hover:text-white border border-sky-500/30 font-bold py-2 px-3.5 rounded-xl transition flex items-center justify-center gap-1.5 text-xs sm:text-sm"
                >
                  <Copy className="w-4 h-4" />
                  {copiedAddressesOnly ? 'Copied! (এড্রেস কপি হয়েছে)' : 'Copy Address Only (শুধু এড্রেস কপি)'}
                </button>
                <button
                  onClick={handleMakeSheet}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2 px-3.5 rounded-xl transition flex items-center justify-center gap-1.5 text-xs sm:text-sm"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  Make Sheet (সিড তৈরি করুন)
                </button>
                <button
                  onClick={handleCopySheet}
                  className="bg-amber-500/15 hover:bg-amber-500 text-amber-300 hover:text-slate-950 border border-amber-500/30 font-bold py-2 px-3.5 rounded-xl transition flex items-center justify-center gap-1.5 text-xs sm:text-sm"
                >
                  <Copy className="w-4 h-4" />
                  {copiedSheet ? 'Sheet Copied! (সিড কপি হয়েছে)' : 'Copy Sheet (সিড কপি করুন)'}
                </button>
              </div>
            </div>
            {filteredSubmissions.length === 0 ? (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center">
                <Shield className="w-12 h-12 text-slate-700 mx-auto mb-4" />
                <h3 className="text-lg font-bold text-slate-400">No {submissionsTab.toLowerCase()} submissions</h3>
              </div>
            ) : (
              filteredSubmissions.map((sub) => {
                let parsedCreds: any = sub.credentials_json;
                try {
                  if (typeof parsedCreds === 'string') {
                    parsedCreds = JSON.parse(parsedCreds);
                  }
                } catch(e) {}
                
                return (

                <div key={sub.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg flex flex-col md:flex-row gap-5 hover:border-slate-700 transition">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-3">
                      <span className={`px-2.5 py-1 text-[10px] uppercase tracking-wider font-black rounded-full ${
                        sub.type === 'gmail' ? 'bg-red-500/10 text-red-400' : 
                        sub.type === 'facebook' ? 'bg-blue-500/10 text-blue-400' : 
                        sub.type === 'instagram' ? 'bg-pink-500/10 text-pink-400' :
                        sub.type === 'microjob' ? 'bg-indigo-500/10 text-indigo-400' :
                        'bg-amber-500/10 text-amber-400'
                      }`}>
                        {sub.type} {sub.type === 'microjob' || sub.type === 'dailyjob' ? 'Submission' : 'Account'}
                      </span>
                      <span className="text-xs text-slate-500 font-medium">{formatDateTime(sub.created_at)}</span>
                    </div>
                    
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                      <div>
                        <p className="text-xs text-slate-500 mb-1">Submitted By</p>
                        <p className="text-sm font-semibold text-slate-200">{sub.user?.fullName}</p>
                        <p className="text-xs text-slate-400">{sub.user?.email}</p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500 mb-1">
                          {submissionsTab === 'Pending' && (!sub.table_source || sub.table_source === 'submissions')
                            ? 'Approve Reward Amount (৳ পরিবর্তনযোগ্য)'
                            : 'Reward Value'}
                        </p>
                        {submissionsTab === 'Pending' && (!sub.table_source || sub.table_source === 'submissions') ? (
                          <div className="flex items-center gap-2">
                            <span className="text-emerald-400 font-bold text-base">৳</span>
                            <input
                              type="number"
                              min={0}
                              step="0.5"
                              value={editingSubAmounts[sub.id] ?? String(sub.price_at_submission ?? 0)}
                              onChange={(e) =>
                                setEditingSubAmounts((prev) => ({ ...prev, [sub.id]: e.target.value }))
                              }
                              className="w-28 bg-slate-950 border border-slate-700 focus:border-emerald-500 rounded-lg px-2.5 py-1 text-base font-bold text-emerald-400 outline-none"
                            />
                          </div>
                        ) : (
                          <p className="text-lg font-bold text-emerald-400">৳{sub.price_at_submission}</p>
                        )}
                      </div>
                    </div>

                    <div className="bg-slate-950 rounded-xl p-4 font-mono text-xs text-slate-300 border border-slate-800">
                      <p className="text-[10px] text-slate-500 mb-2 uppercase tracking-wider">Credentials</p>
                      {sub.type === 'gmail' && (
                        <div className="space-y-1">
                          <p className="flex items-center gap-2"><span className="text-indigo-400">Email:</span> {parsedCreds.email} <Copy className="w-3 h-3 cursor-pointer hover:text-white" onClick={() => navigator.clipboard.writeText(parsedCreds.email)} /></p>
                          <p className="flex items-center gap-2"><span className="text-indigo-400">Password:</span> {parsedCreds.password} <Copy className="w-3 h-3 cursor-pointer hover:text-white" onClick={() => navigator.clipboard.writeText(parsedCreds.password)} /></p>
                          <p className="flex items-center gap-2"><span className="text-indigo-400">Recovery:</span> {parsedCreds.recoveryEmail} <Copy className="w-3 h-3 cursor-pointer hover:text-white" onClick={() => navigator.clipboard.writeText(parsedCreds.recoveryEmail)} /></p>
                        </div>
                      )}
                      {sub.type === 'facebook' && (
                        <div className="space-y-1">
                          {parsedCreds.fbUid && (
                            <p className="flex items-center gap-2"><span className="text-indigo-400">User ID (UID):</span> {parsedCreds.fbUid} <Copy className="w-3 h-3 cursor-pointer hover:text-white" onClick={() => navigator.clipboard.writeText(parsedCreds.fbUid)} /></p>
                          )}
                          {parsedCreds.emailPhone && (
                            <p className="flex items-center gap-2"><span className="text-indigo-400">Email/Phone:</span> {parsedCreds.emailPhone} <Copy className="w-3 h-3 cursor-pointer hover:text-white" onClick={() => navigator.clipboard.writeText(parsedCreds.emailPhone)} /></p>
                          )}
                          {!parsedCreds.fbUid && !parsedCreds.emailPhone && (
                            <p className="flex items-center gap-2"><span className="text-indigo-400">Number/Email:</span> {parsedCreds.identifier || parsedCreds.fbUid} <Copy className="w-3 h-3 cursor-pointer hover:text-white" onClick={() => navigator.clipboard.writeText(parsedCreds.identifier || parsedCreds.fbUid)} /></p>
                          )}
                          <p className="flex items-center gap-2"><span className="text-indigo-400">Password:</span> {parsedCreds.password || parsedCreds.fbPassword} <Copy className="w-3 h-3 cursor-pointer hover:text-white" onClick={() => navigator.clipboard.writeText(parsedCreds.password || parsedCreds.fbPassword)} /></p>
                          {(parsedCreds.cookies || parsedCreds.twoFAKey || parsedCreds.fb2FA) && <p className="flex items-center gap-2"><span className="text-indigo-400">{parsedCreds.cookies ? 'Cookies' : '2FA Key'}:</span> <span className="truncate max-w-[200px]">{parsedCreds.cookies || parsedCreds.twoFAKey || parsedCreds.fb2FA}</span> <Copy className="w-3 h-3 cursor-pointer hover:text-white" onClick={() => navigator.clipboard.writeText(parsedCreds.cookies || parsedCreds.twoFAKey || parsedCreds.fb2FA)} /></p>}
                          <p><span className="text-indigo-400">Profile Link:</span> {parsedCreds.profileLink || `https://facebook.com/profile.php?id=${parsedCreds.fbUid || parsedCreds.identifier}`}</p>
                        </div>
                      )}
                      
                      {(sub.type === 'microjob' || sub.type === 'dailyjob') && parsedCreds && (
                        <div className="space-y-3 font-sans">
                          <p className="text-xs text-slate-200">
                            <span className="text-indigo-400 font-bold">Job Title:</span> {parsedCreds.job_title || 'N/A'}
                          </p>
                          <div className="bg-slate-900/80 p-3 rounded-xl border border-slate-800 space-y-1">
                            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Text proof (টেক্সট প্রুফ):</p>
                            <p className="text-xs font-mono text-emerald-400 break-words">{parsedCreds.proof || 'N/A'}</p>
                          </div>
                          
                          {parsedCreds.proof_image ? (
                            <div className="bg-slate-900/80 p-3 rounded-xl border border-slate-800 space-y-2">
                              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Screenshot proof (স্ক্রিনশট প্রুফ):</p>
                              {String(parsedCreds.proof_image).startsWith('data:image') || String(parsedCreds.proof_image).startsWith('http') ? (
                                <div 
                                  className="relative inline-block group cursor-pointer overflow-hidden rounded-xl border border-slate-700 hover:border-indigo-500 transition shadow-lg"
                                  onClick={() => setSelectedImageModal(parsedCreds.proof_image)}
                                >
                                  <img 
                                    src={parsedCreds.proof_image} 
                                    alt="Screenshot Proof" 
                                    className="max-h-44 object-cover rounded-xl" 
                                  />
                                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white text-[11px] font-bold">
                                    🔍 বড় করে দেখতে ক্লিক করুন
                                  </div>
                                </div>
                              ) : (
                                <p className="text-emerald-400 text-xs font-mono">{parsedCreds.proof_image}</p>
                              )}
                            </div>
                          ) : (
                            <div className="bg-slate-900/50 p-2.5 rounded-xl border border-slate-800/50">
                              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Screenshot proof (স্ক্রিনশট প্রুফ):</p>
                              <p className="text-xs text-slate-600 italic">কোনো স্ক্রিনশট নাই (বা প্রক্রিয়াকরণের পর মুছে ফেলা হয়েছে)</p>
                            </div>
                          )}
                        </div>
                      )}
                      {sub.type === 'instagram' && (
                        <div className="space-y-1">
                          <p className="flex items-center gap-2"><span className="text-indigo-400">Username/Number:</span> {parsedCreds.identifier || parsedCreds.igUid} <Copy className="w-3 h-3 cursor-pointer hover:text-white" onClick={() => navigator.clipboard.writeText(parsedCreds.identifier || parsedCreds.igUid)} /></p>
                          <p className="flex items-center gap-2"><span className="text-indigo-400">Password:</span> {parsedCreds.password || parsedCreds.igPassword} <Copy className="w-3 h-3 cursor-pointer hover:text-white" onClick={() => navigator.clipboard.writeText(parsedCreds.password || parsedCreds.igPassword)} /></p>
                          {(parsedCreds.twoFAKey || parsedCreds.ig2FA) && <p className="flex items-center gap-2"><span className="text-indigo-400">2FA Key:</span> {parsedCreds.twoFAKey || parsedCreds.ig2FA} <Copy className="w-3 h-3 cursor-pointer hover:text-white" onClick={() => navigator.clipboard.writeText(parsedCreds.twoFAKey || parsedCreds.ig2FA)} /></p>}
                          <p><span className="text-indigo-400">Profile Link:</span> {parsedCreds.profileLink || `https://instagram.com/${parsedCreds.igUid || parsedCreds.identifier}`}</p>
                        </div>
                      )}
                    </div>
                  </div>
                  
                  {submissionsTab === 'Pending' && (
                    <div className="flex flex-row md:flex-col justify-end gap-3 border-t border-slate-800 md:border-t-0 pt-4 md:pt-0">
                      <button 
                        onClick={() => handleApproveSubmission(sub)} 
                        disabled={actioningId === sub.id}
                        className="flex-1 md:flex-none bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white border border-emerald-600/30 px-4 py-3 rounded-xl transition flex items-center justify-center gap-2 font-bold text-sm"
                      >
                        {actioningId === sub.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                        এপ্রুভ
                      </button>
                      <button 
                        onClick={() => handleRejectSubmission(sub)} 
                        disabled={actioningId === sub.id}
                        className="flex-1 md:flex-none bg-rose-600/20 hover:bg-rose-600 text-rose-400 hover:text-white border border-rose-600/30 px-4 py-3 rounded-xl transition flex items-center justify-center gap-2 font-bold text-sm"
                      >
                        {actioningId === sub.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
                        রিজেক্ট
                      </button>
                    </div>
                  )}
                </div>
              );
            })
            )}
          </div>
        )}

        {/* Tab 3: Withdrawals */}
        {activeTab === 'withdrawals' && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* High-Contrast Section Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
              <div>
                <h2 className="text-xl font-extrabold text-white tracking-tight flex items-center gap-2">
                  <CreditCard className="w-6 h-6 text-amber-400" />
                  উইথড্র রিকোয়েস্ট তালিকা (Withdrawals History)
                </h2>
                <p className="text-xs text-amber-400 font-bold mt-1">গ্রাহকদের উইথড্র রিকোয়েস্টগুলো পর্যালোচনা করুন এবং হিস্টরি দেখুন।</p>
              </div>
              <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto">
                <button
                  type="button"
                  disabled={loadingWithdrawals}
                  onClick={() => fetchWithdrawalsData()}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black border bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border-slate-700 transition active:scale-95 disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${loadingWithdrawals ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={() => setShowWithdrawControlsInTab((prev) => !prev)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black border transition active:scale-95 ${
                    showWithdrawControlsInTab
                      ? 'bg-indigo-600 text-white border-indigo-500 shadow-lg shadow-indigo-600/20'
                      : 'bg-slate-900 hover:bg-slate-800 text-indigo-400 border-indigo-500/30'
                  }`}
                >
                  <Sliders className="w-4 h-4" />
                  {showWithdrawControlsInTab ? 'কন্ট্রোল বন্ধ করুন' : 'বিকাশ / নগদ কন্ট্রোল'}
                </button>
                <div className="bg-amber-400/10 border border-amber-400/20 rounded-xl px-4 py-2">
                  <p className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                    মোট পেন্ডিং: <span className="text-sm font-black text-white bg-amber-500 px-2.5 py-0.5 rounded-lg ml-1">{pendingWithdrawalsCount}টি</span>
                  </p>
                </div>
              </div>
            </div>

            {/* Quick Status Bar for bKash, Nagad & Referral Requirement */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(['bKash', 'Nagad'] as WithdrawMethodName[]).map((methodName) => {
                const cfg = withdrawSettings[methodName];
                const isBkash = methodName === 'bKash';
                return (
                  <div
                    key={methodName}
                    className={`flex items-center justify-between gap-3 p-4 rounded-2xl border transition ${
                      cfg.enabled
                        ? 'bg-slate-900 border-slate-800'
                        : 'bg-rose-950/20 border-rose-500/30'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-sm font-black ${isBkash ? 'text-pink-400' : 'text-orange-400'}`}>
                          {methodName} ({isBkash ? 'বিকাশ' : 'নগদ'})
                        </span>
                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${
                            cfg.enabled
                              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                              : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                          }`}
                        >
                          {cfg.enabled ? 'চালু (ON)' : 'বন্ধ (OFF)'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">
                        লিমিট: ৳{cfg.min_amount} - ৳{cfg.max_amount}
                        {cfg.disabled_amounts.length > 0 && (
                          <span className="text-rose-400 ml-2">
                            • বন্ধ এমাউন্ট: {cfg.disabled_amounts.map((a) => `৳${a}`).join(', ')}
                          </span>
                        )}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={savingWithdrawSettings}
                      onClick={async () => {
                        const updated: WithdrawSettingsConfig = {
                          ...withdrawSettings,
                          [methodName]: {
                            ...cfg,
                            enabled: !cfg.enabled,
                          },
                        };
                        setWithdrawSettings(updated);
                        await handleSaveWithdrawSettings(updated);
                      }}
                      className={`px-3.5 py-2 rounded-xl text-xs font-black border transition active:scale-95 shrink-0 ${
                        cfg.enabled
                          ? 'bg-rose-500/10 hover:bg-rose-600 text-rose-400 hover:text-white border-rose-500/30'
                          : 'bg-emerald-500/15 hover:bg-emerald-600 text-emerald-400 hover:text-white border-emerald-500/30'
                      }`}
                    >
                      {cfg.enabled ? 'অফ করুন' : 'চালু করুন'}
                    </button>
                  </div>
                );
              })}

              {/* Quick Referral Requirement Card */}
              {(() => {
                const refReq = withdrawSettings.referral_requirement || {
                  enabled: false,
                  required_count: 1,
                  count_mode: 'active' as const,
                };
                return (
                  <div
                    className={`flex items-center justify-between gap-3 p-4 rounded-2xl border transition ${
                      refReq.enabled
                        ? 'bg-cyan-950/20 border-cyan-500/35'
                        : 'bg-slate-900 border-slate-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-black text-cyan-400">
                          রেফার শর্ত (Referral)
                        </span>
                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${
                            refReq.enabled
                              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                              : 'bg-slate-800 text-slate-400 border-slate-700'
                          }`}
                        >
                          {refReq.enabled ? 'চালু (ON)' : 'বন্ধ (OFF)'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">
                        {refReq.enabled
                          ? `প্রয়োজন: ${refReq.required_count} টি (${refReq.count_mode === 'active' ? 'সফল' : 'সব'} রেফার)`
                          : 'রেফার ছাড়াই উইথড্র চালু'}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={savingWithdrawSettings}
                      onClick={async () => {
                        const updated: WithdrawSettingsConfig = {
                          ...withdrawSettings,
                          referral_requirement: {
                            ...refReq,
                            enabled: !refReq.enabled,
                          },
                        };
                        setWithdrawSettings(updated);
                        await handleSaveWithdrawSettings(updated);
                      }}
                      className={`px-3.5 py-2 rounded-xl text-xs font-black border transition active:scale-95 shrink-0 ${
                        refReq.enabled
                          ? 'bg-rose-500/10 hover:bg-rose-600 text-rose-400 hover:text-white border-rose-500/30'
                          : 'bg-cyan-500/15 hover:bg-cyan-600 text-cyan-300 hover:text-white border-cyan-500/30'
                      }`}
                    >
                      {refReq.enabled ? 'অফ করুন' : 'চালু করুন'}
                    </button>
                  </div>
                );
              })()}
            </div>

            {showWithdrawControlsInTab && (
              <WithdrawControlPanel
                config={withdrawSettings}
                onChange={setWithdrawSettings}
                onSave={handleSaveWithdrawSettings}
                saving={savingWithdrawSettings}
              />
            )}

            {/* Withdrawals Sub-Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-4">
              <button onClick={() => setWithdrawalsTab('Pending')} className={`px-4 py-2 rounded-xl text-xs font-bold transition ${withdrawalsTab === 'Pending' ? 'bg-indigo-500 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}>
                Pending ({pendingWithdrawalsCount})
              </button>
              <button onClick={() => setWithdrawalsTab('Approved')} className={`px-4 py-2 rounded-xl text-xs font-bold transition ${withdrawalsTab === 'Approved' ? 'bg-emerald-500 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}>
                Approved / Paid ({approvedWithdrawalsCount})
              </button>
              <button onClick={() => setWithdrawalsTab('Rejected')} className={`px-4 py-2 rounded-xl text-xs font-bold transition ${withdrawalsTab === 'Rejected' ? 'bg-rose-500 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}>
                Rejected ({rejectedWithdrawalsCount})
              </button>
            </div>

            {withdrawalsError && (
              <div className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-4 flex items-center justify-between gap-3 text-xs font-bold text-rose-300">
                <span>উইথড্র ডাটা লোড এরর: {withdrawalsError}</span>
                <button
                  type="button"
                  onClick={() => fetchWithdrawalsData()}
                  className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-white shrink-0"
                >
                  Retry
                </button>
              </div>
            )}

            {(() => {
              const filteredWithdrawals = withdrawals.filter(
                (w) => normalizeWithdrawalStatus(w.status) === withdrawalsTab
              );

              if (filteredWithdrawals.length === 0) {
                return (
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center">
                    <CreditCard className="w-12 h-12 text-slate-700 mx-auto mb-4" />
                    <h3 className="text-lg font-bold text-slate-400">No {withdrawalsTab.toLowerCase()} withdrawals</h3>
                    <p className="text-sm text-slate-500 mt-2">There are no {withdrawalsTab.toLowerCase()} withdrawal requests here currently.</p>
                  </div>
                );
              }

              return filteredWithdrawals.map((withd) => {
                const requestedAmount = Number(withd.amount || 0);
                const methodCfg = resolveWithdrawMethodConfig(withd.paymentMethod, withdrawSettings);
                const feeDeduction = getFeeForAmount(requestedAmount, methodCfg);
                const payableAmount = Math.max(0, requestedAmount - feeDeduction);
                const normalizedStatus = normalizeWithdrawalStatus(withd.status);
                const isBkash = String(withd.paymentMethod || '').trim().toLowerCase() === 'bkash';

                return (
                  <div key={withd.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg flex flex-col gap-4 hover:border-slate-700 transition">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                      <div className="flex items-center gap-2">
                        <span className={`px-3 py-1 text-[10px] uppercase tracking-wider font-black rounded-full ${isBkash ? 'bg-pink-500/10 text-pink-400 border border-pink-500/20' : 'bg-orange-500/10 text-orange-400 border border-orange-500/20'}`}>
                          {withd.paymentMethod} Payment
                        </span>
                        <span className={`px-2 py-0.5 text-[10px] uppercase font-bold rounded-full ${normalizedStatus === 'Pending' ? 'bg-amber-500/10 text-amber-400' : normalizedStatus === 'Approved' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'}`}>
                          {String(withd.status || normalizedStatus)}
                        </span>
                      </div>
                      <span className="text-xs text-slate-400 font-bold font-mono">{formatDateTime(withd.created_at)}</span>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-950 p-4 rounded-xl border border-slate-850">
                      <div>
                        <p className="text-[10px] text-slate-400 uppercase tracking-wider font-extrabold mb-1">User Details (গ্রাহক)</p>
                        <p className="text-sm font-black text-white">{withd.user?.fullName || 'Unknown User'}</p>
                        {withd.user?.telegramUsername && (
                          <p className="text-xs text-sky-400 font-mono mt-0.5">@{withd.user.telegramUsername}</p>
                        )}
                        {withd.user?.email && (
                          <p className="text-xs text-slate-300 font-medium font-mono mt-0.5 break-all">{withd.user.email}</p>
                        )}
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400 uppercase tracking-wider font-extrabold mb-1">Transfer To (নাম্বার)</p>
                        <p className="text-base font-black text-amber-400 flex items-center gap-2 font-mono">
                          {withd.accountNumber || 'N/A'}
                          {withd.accountNumber && (
                            <Copy
                              className="w-4 h-4 cursor-pointer text-slate-400 hover:text-white transition"
                              onClick={() => copyTextSafely(withd.accountNumber)}
                            />
                          )}
                        </p>
                      </div>
                      <div className="bg-slate-900/60 p-3 rounded-lg border border-slate-800/80">
                        <p className="text-[10px] text-slate-400 uppercase tracking-wider font-extrabold mb-1.5">Amount Details (টাকা)</p>
                        <div className="space-y-1 text-xs">
                          <div className="flex justify-between text-slate-300 font-bold">
                            <span>উইথড্র পরিমাণ:</span>
                            <span className="font-extrabold text-white">৳{requestedAmount}</span>
                          </div>
                          <div className="flex justify-between text-rose-400 font-bold">
                            <span>সার্ভিস ফি:</span>
                            <span className="font-extrabold">-৳{feeDeduction}</span>
                          </div>
                          <div className="flex justify-between text-emerald-400 font-black border-t border-slate-800 pt-1.5 mt-1 text-sm">
                            <span>গ্রাহক পাবে (Net):</span>
                            <span>৳{payableAmount}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {withdrawalsTab === 'Pending' && (
                      <div className="flex flex-row gap-3 pt-2 justify-end">
                        <button 
                          onClick={() => handleApproveWithdrawal(withd.id)} 
                          disabled={actioningId === withd.id}
                          className="flex-1 sm:flex-none bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white border border-emerald-600/30 px-5 py-3 rounded-xl transition flex items-center justify-center gap-2 font-black text-xs sm:text-sm shadow-md"
                        >
                          {actioningId === withd.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                          পরিশোধিত (Approve)
                        </button>
                        <button 
                          onClick={() => handleRejectWithdrawal(withd)} 
                          disabled={actioningId === withd.id}
                          className="flex-1 sm:flex-none bg-rose-600/20 hover:bg-rose-600 text-rose-400 hover:text-white border border-rose-600/30 px-5 py-3 rounded-xl transition flex items-center justify-center gap-2 font-black text-xs sm:text-sm shadow-md"
                        >
                          {actioningId === withd.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
                          বাতিল (Reject)
                        </button>
                      </div>
                    )}

                    {withdrawalsTab === 'Approved' && (
                      <div className="flex flex-row gap-3 pt-2 justify-end">
                        <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 px-4 py-2 rounded-xl text-xs font-black">
                          Approved & Paid (অনুমোদিত)
                        </span>
                      </div>
                    )}

                    {withdrawalsTab === 'Rejected' && (
                      <div className="flex flex-row gap-3 pt-2 justify-end">
                        <span className="bg-rose-500/10 text-rose-400 border border-rose-500/25 px-4 py-2 rounded-xl text-xs font-black">
                          Rejected & Refunded (প্রত্যাখ্যাত ও রিফান্ডেড)
                        </span>
                      </div>
                    )}
                  </div>
                );
              });
            })()}
          </div>
        )}


        {/* Tab 4: User Management */}
        {activeTab === 'users' && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Auto-Ban Quick Control Banner in User Management */}
            <div
              className={`p-4 rounded-2xl border flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition ${
                autoBanConfig.enabled
                  ? 'bg-rose-950/15 border-rose-500/30'
                  : 'bg-slate-900 border-slate-800'
              }`}
            >
              <div className="flex items-start gap-3">
                <ShieldAlert className={`w-5 h-5 shrink-0 mt-0.5 ${autoBanConfig.enabled ? 'text-rose-400' : 'text-slate-500'}`} />
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-black text-white">অটো সাসপেন্ড (Success Rate Auto-Ban)</span>
                    <span
                      className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${
                        autoBanConfig.enabled
                          ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                          : 'bg-slate-800 text-slate-400 border-slate-700'
                      }`}
                    >
                      {autoBanConfig.enabled ? 'চালু (ON)' : 'বন্ধ (OFF)'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {autoBanConfig.enabled
                      ? `কমপক্ষে ${autoBanConfig.min_reviewed_count}টি কাজ রিভিউয়ের পর সাকসেস রেট ${autoBanConfig.min_success_rate}%-এর নিচে নামলে একাউন্ট অটো ব্যান হবে।`
                      : 'অটো-ব্যান বর্তমানে বন্ধ রয়েছে। সাকসেস রেট কমলেও কোনো একাউন্ট অটো সাসপেন্ড হবে না।'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5">
                  <span className="text-[11px] font-bold text-slate-400">রেট &lt;</span>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    step="0.01"
                    value={autoBanConfig.min_success_rate}
                    onChange={(e) =>
                      setAutoBanConfig({
                        ...autoBanConfig,
                        min_success_rate: Math.min(99, Math.max(1, Number(e.target.value) || 1)),
                      })
                    }
                    className="w-16 bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-xs font-black text-rose-300 outline-none text-center"
                  />
                  <span className="text-[11px] font-bold text-slate-400">%</span>
                </div>

                <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5">
                  <span className="text-[11px] font-bold text-slate-400">মিনিমাম কাজ:</span>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    step={1}
                    value={autoBanConfig.min_reviewed_count}
                    onChange={(e) =>
                      setAutoBanConfig({
                        ...autoBanConfig,
                        min_reviewed_count: Math.max(1, Math.floor(Number(e.target.value) || 1)),
                      })
                    }
                    className="w-14 bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-xs font-black text-amber-300 outline-none text-center"
                  />
                </div>

                <button
                  type="button"
                  disabled={savingAutoBanConfig}
                  onClick={() => handleSaveAutoBanConfig(autoBanConfig)}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black transition active:scale-95 disabled:opacity-50"
                >
                  {savingAutoBanConfig ? 'Saving...' : 'Save'}
                </button>

                <button
                  type="button"
                  disabled={savingAutoBanConfig}
                  onClick={async () => {
                    const updated: AutoBanConfig = {
                      ...autoBanConfig,
                      enabled: !autoBanConfig.enabled,
                    };
                    setAutoBanConfig(updated);
                    await handleSaveAutoBanConfig(updated);
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black border transition active:scale-95 disabled:opacity-50 ${
                    autoBanConfig.enabled
                      ? 'bg-rose-500/15 hover:bg-rose-600 text-rose-300 hover:text-white border-rose-500/30'
                      : 'bg-emerald-500/15 hover:bg-emerald-600 text-emerald-300 hover:text-white border-emerald-500/30'
                  }`}
                >
                  {autoBanConfig.enabled ? 'অফ করুন' : 'চালু করুন'}
                </button>
              </div>
            </div>

            {/* Search, Filter, Sort & Controls Bar */}
            <div className="bg-slate-900 p-5 border border-slate-800 rounded-2xl shadow-lg space-y-4">
              <div className="flex flex-col lg:flex-row gap-3 justify-between items-stretch lg:items-center">
                {/* Search input with clear button */}
                <div className="relative flex-1 min-w-[240px]">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search by name, email, phone, IP or ID..."
                    value={userSearchQuery}
                    onChange={(e) => setUserSearchQuery(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 text-slate-200 pl-10 pr-9 py-2.5 rounded-xl text-sm outline-none transition"
                  />
                  {userSearchQuery && (
                    <button
                      onClick={() => setUserSearchQuery('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Filters and controls */}
                <div className="flex flex-wrap items-center gap-2.5">
                  {/* Status Filter */}
                  <select
                    value={userStatusFilter}
                    onChange={(e) => setUserStatusFilter(e.target.value as 'all' | 'active' | 'blocked')}
                    className="bg-slate-950 border border-slate-800 text-slate-300 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-bold focus:outline-none focus:border-indigo-500 transition cursor-pointer outline-none"
                  >
                    <option value="all">All Status ({usersData.length})</option>
                    <option value="active">Active Users ({usersData.filter(u => !u.is_blocked).length})</option>
                    <option value="blocked">Blocked Users ({usersData.filter(u => u.is_blocked).length})</option>
                  </select>

                  {/* Sort By */}
                  <select
                    value={userSortBy}
                    onChange={(e) => setUserSortBy(e.target.value as any)}
                    className="bg-slate-950 border border-slate-800 text-slate-300 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-bold focus:outline-none focus:border-indigo-500 transition cursor-pointer outline-none"
                  >
                    <option value="newest">Sort: Newest First</option>
                    <option value="recently_active">Sort: Recently Active</option>
                    <option value="oldest">Sort: Oldest First</option>
                    <option value="balance_high">Sort: Highest Balance</option>
                    <option value="balance_low">Sort: Lowest Balance</option>
                    <option value="jobs_high">Sort: Most Completed Jobs</option>
                    <option value="referrals_high">Sort: Most Active Referrals</option>
                    <option value="blocked_first">Sort: Blocked First</option>
                  </select>

                  {/* Per Page */}
                  <select
                    value={userPageSize}
                    onChange={(e) => setUserPageSize(Number(e.target.value))}
                    className="bg-slate-950 border border-slate-800 text-slate-300 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-bold focus:outline-none focus:border-indigo-500 transition cursor-pointer outline-none"
                  >
                    <option value={25}>25 / page</option>
                    <option value={50}>50 / page</option>
                    <option value={100}>100 / page</option>
                    <option value={200}>200 / page</option>
                    <option value={999999}>View All</option>
                  </select>

                  {/* Refresh Users Button */}
                  <button
                    onClick={() => fetchAllUsersData()}
                    disabled={isRefreshingUsers}
                    title="Reload all users from database"
                    className="flex items-center gap-1.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white px-3 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition active:scale-95 shrink-0"
                  >
                    <RefreshCw className={`w-4 h-4 text-indigo-400 ${isRefreshingUsers ? 'animate-spin' : ''}`} />
                    <span className="hidden sm:inline">Refresh</span>
                  </button>
                </div>
              </div>

              {/* Active & Recent Activity Quick Filters */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/60">
                <button
                  type="button"
                  onClick={() => setUserPresenceFilter('all')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    userPresenceFilter === 'all'
                      ? 'bg-indigo-600/20 border-indigo-500/50 text-indigo-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                  }`}
                >
                  সব ইউজার
                  <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-slate-900 text-slate-300">
                    {usersData.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setUserPresenceFilter('online')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    userPresenceFilter === 'online'
                      ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-emerald-300 hover:border-emerald-500/30'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)] animate-pulse" />
                  এক্টিভ (Online)
                  <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                    {presenceStats.online}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setUserPresenceFilter('recent')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    userPresenceFilter === 'recent'
                      ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-amber-300 hover:border-amber-500/30'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  রিসেন্ট এক্টিভিটি (1h)
                  <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300">
                    {presenceStats.recent}
                  </span>
                </button>
              </div>

              {/* Stats & Summary Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 pt-2 border-t border-slate-800/60 font-semibold">
                <div>
                  Showing{' '}
                  <span className="text-slate-200 font-bold">
                    {totalUsersCount === 0 ? 0 : (currentPage - 1) * userPageSize + 1}
                  </span>{' '}
                  to{' '}
                  <span className="text-slate-200 font-bold">
                    {Math.min(currentPage * userPageSize, totalUsersCount)}
                  </span>{' '}
                  of <span className="text-indigo-400 font-black">{totalUsersCount}</span> matching users
                  {totalUsersCount !== usersData.length && (
                    <span className="text-slate-500 ml-1.5">(Total in database: {usersData.length})</span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span className="bg-slate-950 px-3 py-1 rounded-lg border border-slate-800">
                    Total Registered: <span className="text-indigo-400 font-black">{usersData.length}</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Users List Table */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-950/50 border-b border-slate-800 text-xs text-slate-400 uppercase tracking-wider">
                      <th className="p-4 font-bold">Name & ID</th>
                      <th className="p-4 font-bold">Contact</th>
                      <th className="p-4 font-bold">IP Address</th>
                      <th className="p-4 font-bold">Wallet Balance</th>
                      <th className="p-4 font-bold">Referrals</th>
                      <th className="p-4 font-bold">Status</th>
                      <th className="p-4 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/50">
                    {paginatedUsers.map((usr) => {
                      const refStats = referralCountsByUser[usr.id] || { active: 0, pending: 0, expired: 0, total: 0 };
                      return (
                      <tr key={usr.id} className="hover:bg-slate-800/20 transition">
                        <td className="p-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-full bg-slate-850 border border-slate-800 flex items-center justify-center text-indigo-400 font-black text-sm shrink-0">
                              {usr.full_name ? usr.full_name[0].toUpperCase() : <User className="w-4 h-4" />}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="font-bold text-slate-200 truncate">{usr.full_name || 'No Name'}</p>
                                {usr.role === 'admin' && (
                                  <span className="px-1.5 py-0.5 text-[8px] tracking-wider uppercase font-extrabold text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 rounded">
                                    Admin
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 font-mono truncate">ID: {usr.id.slice(0, 8)}...</p>
                            </div>
                          </div>
                        </td>
                        <td className="p-4 text-xs">
                          <p className="text-slate-300 font-mono">{usr.email}</p>
                          {usr.phone_number && (
                            <p className="text-slate-500 font-mono mt-0.5 text-[11px]">{usr.phone_number}</p>
                          )}
                        </td>
                        <td className="p-4 text-xs">
                          {(() => {
                            const presence = getUserPresence(usr.last_seen_at, presenceNow);
                            return (
                              <div className="inline-flex items-center gap-2">
                                {usr.last_ip ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard.writeText(usr.last_ip);
                                      showToast(`IP copied: ${usr.last_ip}`, 'success');
                                    }}
                                    title="Click to copy IP"
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 hover:border-indigo-500/40 text-cyan-300 font-mono text-[11px] font-semibold transition active:scale-95"
                                  >
                                    <Globe className="w-3 h-3 text-cyan-400 shrink-0" />
                                    <span>{usr.last_ip}</span>
                                  </button>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 font-medium">
                                    <Globe className="w-3 h-3 text-slate-600" />
                                    Not recorded
                                  </span>
                                )}

                                {presence.status === 'online' && (
                                  <span
                                    title="অনলাইনে আছেন (Active now)"
                                    className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.95)] animate-pulse shrink-0"
                                  />
                                )}
                                {presence.status === 'recent' && presence.label && (
                                  <span
                                    title={`${presence.label} আগে অফলাইন হয়েছেন`}
                                    className="px-1.5 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 font-mono text-[10px] font-black leading-none tabular-nums shrink-0"
                                  >
                                    {presence.label}
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="p-4">
                          <span
                            className={`font-black text-sm ${
                              Number(usr.wallet_balance || 0) < 0
                                ? 'text-rose-400 font-mono bg-rose-500/10 px-2 py-0.5 rounded-md border border-rose-500/20'
                                : 'text-emerald-400'
                            }`}
                          >
                            ৳{usr.wallet_balance}
                          </span>
                        </td>
                        <td className="p-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-black rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                              {refStats.active} Active
                            </span>
                            {refStats.pending > 0 && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-black rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/25">
                                {refStats.pending} Pending
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-bold rounded-full border ${
                                usr.is_blocked
                                  ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                                  : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  usr.is_blocked ? 'bg-rose-400' : 'bg-emerald-400'
                                }`}
                              ></span>
                              {usr.is_blocked ? 'Blocked' : 'Active'}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleToggleUserVerified(usr)}
                              title="Click to toggle account verification status"
                              className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold rounded-full border transition ${
                                usr.is_verified
                                  ? 'bg-violet-500/15 text-violet-300 border-violet-500/30 hover:bg-violet-500/25'
                                  : 'bg-slate-800/80 text-slate-400 border-slate-700 hover:text-white'
                              }`}
                            >
                              <ShieldCheck className="w-3 h-3" />
                              {usr.is_verified ? 'Verified' : 'Unverified'}
                            </button>
                          </div>
                        </td>
                        <td className="p-4 text-right">
                          <div className="flex items-center justify-end gap-2.5">
                            {/* Edit Balance Button */}
                            <button
                              onClick={() => {
                                setEditingUser(usr);
                                setEditBalanceValue(String(usr.wallet_balance));
                              }}
                              title="Edit Balance"
                              className="p-2 bg-slate-800 hover:bg-slate-750 text-indigo-400 hover:text-indigo-300 rounded-lg transition active:scale-95 border border-slate-700/40"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>

                            {/* View Details Button */}
                            <button
                              onClick={() => handleViewDetails(usr)}
                              title="View Details"
                              className="p-2 bg-slate-800 hover:bg-slate-750 text-indigo-400 hover:text-indigo-300 rounded-lg transition active:scale-95 border border-slate-700/40"
                            >
                              <Eye className="w-4 h-4" />
                            </button>

                            {/* Block/Unblock switch toggle (Admins are strictly protected) */}
                            {isAdminRecord(usr) ? (
                              <span
                                title="এডমিন একাউন্ট কখনো সাসপেন্ড করা যাবে না"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-[10px] font-black"
                              >
                                <ShieldCheck className="w-3 h-3" />
                                Protected
                              </span>
                            ) : (
                              <div
                                className="flex items-center gap-2"
                                title={usr.is_blocked ? 'Unblock User (৳20 fee deducted)' : 'Block User'}
                              >
                                <label className="relative inline-flex items-center cursor-pointer">
                                  <input
                                    type="checkbox"
                                    className="sr-only peer"
                                    checked={!usr.is_blocked}
                                    onChange={() => handleToggleBlock(usr)}
                                  />
                                  <div className="w-9 h-5 bg-rose-500/20 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500"></div>
                                </label>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>

                {totalUsersCount === 0 && (
                  <div className="p-12 text-center text-slate-500 font-bold space-y-2">
                    <p>No users found matching your filters.</p>
                    {userSearchQuery && (
                      <button
                        onClick={() => setUserSearchQuery('')}
                        className="text-xs text-indigo-400 hover:underline"
                      >
                        Clear search
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Bottom Pagination Bar */}
              {!isAllPages && totalPages > 1 && (
                <div className="p-4 border-t border-slate-800/80 bg-slate-950/40 flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="text-xs text-slate-400 font-semibold">
                    Page <span className="text-slate-200 font-bold">{currentPage}</span> of{' '}
                    <span className="text-slate-200 font-bold">{totalPages}</span> ({totalUsersCount} users)
                  </div>

                  <div className="flex items-center gap-1.5">
                    {/* First Page */}
                    <button
                      onClick={() => setUserPage(1)}
                      disabled={currentPage <= 1}
                      title="First Page"
                      className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition"
                    >
                      <ChevronsLeft className="w-4 h-4" />
                    </button>

                    {/* Prev Page */}
                    <button
                      onClick={() => setUserPage(prev => Math.max(1, prev - 1))}
                      disabled={currentPage <= 1}
                      title="Previous Page"
                      className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>

                    {/* Page Numbers display */}
                    <div className="flex items-center gap-1 px-1">
                      {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                        let pageNum: number;
                        if (totalPages <= 5) {
                          pageNum = i + 1;
                        } else if (currentPage <= 3) {
                          pageNum = i + 1;
                        } else if (currentPage >= totalPages - 2) {
                          pageNum = totalPages - 4 + i;
                        } else {
                          pageNum = currentPage - 2 + i;
                        }
                        return (
                          <button
                            key={pageNum}
                            onClick={() => setUserPage(pageNum)}
                            className={`min-w-[32px] h-8 text-xs font-bold rounded-lg transition ${
                              currentPage === pageNum
                                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                                : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {pageNum}
                          </button>
                        );
                      })}
                    </div>

                    {/* Next Page */}
                    <button
                      onClick={() => setUserPage(prev => Math.min(totalPages, prev + 1))}
                      disabled={currentPage >= totalPages}
                      title="Next Page"
                      className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>

                    {/* Last Page */}
                    <button
                      onClick={() => setUserPage(totalPages)}
                      disabled={currentPage >= totalPages}
                      title="Last Page"
                      className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition"
                    >
                      <ChevronsRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 5: Micro Jobs */}
        {activeTab === 'micro_jobs' && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
              <h3 className="text-lg font-bold text-white mb-4">Add New Micro Job</h3>
              <form onSubmit={async (e) => {
                e.preventDefault();
                try {
                  let payload: any = {
                    title: newJob.title,
                    description: newJob.description,
                    reward_amount: Number(newJob.reward_amount),
                    require_screenshot: newJob.require_screenshot,
                    status: true,
                  };
                  let { data, error } = await supabase.from('micro_jobs').insert([payload]).select();
                  
                  if (error && (error.message.includes('require_screenshot') || error.message.includes('status') || error.message.includes('schema cache'))) {
                    delete payload.require_screenshot;
                    delete payload.status;
                    const res = await supabase.from('micro_jobs').insert([payload]).select();
                    data = res.data;
                    error = res.error;
                  }

                  if (error) throw error;
                  if (data && data[0]) {
                    const metaRes = await saveMicroJobMeta(
                      data[0].id,
                      {
                        instructions: newJob.instructions,
                        region: newJob.region,
                        duration: newJob.duration,
                        max_workers: Number(newJob.max_workers) || DEFAULT_MICRO_JOB_META.max_workers,
                      },
                      microJobMetaMap
                    );
                    setMicroJobMetaMap(metaRes.map);
                    setMicroJobs([data[0], ...microJobs]);
                    setNewJob({
                      title: '',
                      description: '',
                      instructions: '',
                      region: DEFAULT_MICRO_JOB_META.region,
                      duration: DEFAULT_MICRO_JOB_META.duration,
                      max_workers: String(DEFAULT_MICRO_JOB_META.max_workers),
                      reward_amount: '',
                      require_screenshot: false,
                    });
                    showToast('Micro Job created successfully!', 'success');
                  }
                } catch (err: any) {
                  showToast('Error: ' + err.message, 'error');
                }
              }} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-1">Job Title (জবের টাইটেল)</label>
                  <input required value={newJob.title} onChange={e => setNewJob({...newJob, title: e.target.value})} type="text" className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-200" placeholder="যেমন: ইউটিউব ভিডিও দেখে ইনকাম" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-400 mb-1">Region (এলাকা)</label>
                    <input value={newJob.region} onChange={e => setNewJob({...newJob, region: e.target.value})} type="text" className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-200" placeholder="International" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-400 mb-1">Duration (সময়সীমা)</label>
                    <input value={newJob.duration} onChange={e => setNewJob({...newJob, duration: e.target.value})} type="text" className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-200" placeholder="1 day" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-400 mb-1">Worker Limit (সর্বোচ্চ ওয়ার্কার)</label>
                    <input required min={1} value={newJob.max_workers} onChange={e => setNewJob({...newJob, max_workers: e.target.value})} type="number" className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-200" placeholder="1000" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-1">Description (জবের ডেসক্রিপশন)</label>
                  <textarea required value={newJob.description} onChange={e => setNewJob({...newJob, description: e.target.value})} className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 min-h-[90px]" placeholder="কাজ সম্পর্কে সংক্ষিপ্ত বিবরণ লিখুন..." />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-1">Instructions (কাজের নির্দেশনা - প্রতি লাইনে ১টি ধাপ)</label>
                  <textarea value={newJob.instructions} onChange={e => setNewJob({...newJob, instructions: e.target.value})} className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 min-h-[100px]" placeholder={"1. লিংকে গিয়ে ভিডিওটি সম্পূর্ণ দেখুন\n2. লাইক ও সাবস্ক্রাইব করে স্ক্রিনশট নিন\n3. প্রমাণ বক্সে আপনার ইউজারনেম ও স্ক্রিনশট জমা দিন"} />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-1">Reward Amount (৳)</label>
                  <input required value={newJob.reward_amount} onChange={e => setNewJob({...newJob, reward_amount: e.target.value})} type="number" step="0.01" className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-200" placeholder="0.00" />
                </div>

                <div className="flex items-center gap-3 bg-slate-950 p-4 rounded-xl border border-slate-800">
                  <input
                    type="checkbox"
                    id="require_screenshot_micro"
                    checked={newJob.require_screenshot}
                    onChange={e => setNewJob({...newJob, require_screenshot: e.target.checked})}
                    className="w-5 h-5 accent-indigo-600 rounded cursor-pointer"
                  />
                  <label htmlFor="require_screenshot_micro" className="text-xs font-bold text-slate-300 cursor-pointer flex-1">
                    Require Screenshot Upload? (ইউজারকে কাজের প্রমাণ হিসেবে স্ক্রিনশট দিতেই হবে)
                  </label>
                </div>
                <button type="submit" className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3 px-4 rounded-xl transition cursor-pointer">Create Micro Job</button>
              </form>
            </div>

            {editingMicroJob && (
              <div className="bg-slate-900 border border-indigo-500/40 rounded-2xl p-6 shadow-xl space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-bold text-indigo-300 flex items-center gap-2">
                    <Edit2 className="w-4 h-4" /> Edit Micro Job
                  </h3>
                  <button
                    type="button"
                    onClick={() => setEditingMicroJob(null)}
                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setSavingMicroJobEdit(true);
                    try {
                      let updatePayload: any = {
                        title: editingMicroJob.title,
                        description: editingMicroJob.description,
                        reward_amount: Number(editingMicroJob.reward_amount),
                        require_screenshot: editingMicroJob.require_screenshot,
                      };
                      let { error } = await supabase
                        .from('micro_jobs')
                        .update(updatePayload)
                        .eq('id', editingMicroJob.id);

                      if (error && (error.message.includes('require_screenshot') || error.message.includes('schema cache'))) {
                        delete updatePayload.require_screenshot;
                        const retry = await supabase
                          .from('micro_jobs')
                          .update(updatePayload)
                          .eq('id', editingMicroJob.id);
                        error = retry.error;
                      }

                      if (error) throw error;

                      const metaRes = await saveMicroJobMeta(
                        editingMicroJob.id,
                        {
                          instructions: editingMicroJob.instructions,
                          region: editingMicroJob.region,
                          duration: editingMicroJob.duration,
                          max_workers: Number(editingMicroJob.max_workers) || DEFAULT_MICRO_JOB_META.max_workers,
                        },
                        microJobMetaMap
                      );
                      setMicroJobMetaMap(metaRes.map);

                      setMicroJobs(
                        microJobs.map((j) =>
                          j.id === editingMicroJob.id
                            ? {
                                ...j,
                                title: editingMicroJob.title,
                                description: editingMicroJob.description,
                                reward_amount: Number(editingMicroJob.reward_amount),
                                require_screenshot: editingMicroJob.require_screenshot,
                              }
                            : j
                        )
                      );
                      setEditingMicroJob(null);
                      showToast('Micro Job updated successfully!', 'success');
                    } catch (err: any) {
                      showToast('Error updating Micro Job: ' + err.message, 'error');
                    } finally {
                      setSavingMicroJobEdit(false);
                    }
                  }}
                  className="space-y-4"
                >
                  <div>
                    <label className="block text-xs font-bold text-slate-400 mb-1">Job Title</label>
                    <input
                      required
                      value={editingMicroJob.title}
                      onChange={(e) => setEditingMicroJob({ ...editingMicroJob, title: e.target.value })}
                      type="text"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-200"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-400 mb-1">Region</label>
                      <input
                        value={editingMicroJob.region}
                        onChange={(e) => setEditingMicroJob({ ...editingMicroJob, region: e.target.value })}
                        type="text"
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-400 mb-1">Duration</label>
                      <input
                        value={editingMicroJob.duration}
                        onChange={(e) => setEditingMicroJob({ ...editingMicroJob, duration: e.target.value })}
                        type="text"
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-400 mb-1">Worker Limit</label>
                      <input
                        required
                        min={1}
                        value={editingMicroJob.max_workers}
                        onChange={(e) => setEditingMicroJob({ ...editingMicroJob, max_workers: e.target.value })}
                        type="number"
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-200"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-400 mb-1">Description</label>
                    <textarea
                      required
                      value={editingMicroJob.description}
                      onChange={(e) => setEditingMicroJob({ ...editingMicroJob, description: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 min-h-[90px]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-400 mb-1">Instructions (কাজের নির্দেশনা)</label>
                    <textarea
                      value={editingMicroJob.instructions}
                      onChange={(e) => setEditingMicroJob({ ...editingMicroJob, instructions: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 min-h-[100px]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-400 mb-1">Reward Amount (৳)</label>
                    <input
                      required
                      value={editingMicroJob.reward_amount}
                      onChange={(e) => setEditingMicroJob({ ...editingMicroJob, reward_amount: e.target.value })}
                      type="number"
                      step="0.01"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-200"
                    />
                  </div>
                  <div className="flex items-center gap-3 bg-slate-950 p-4 rounded-xl border border-slate-800">
                    <input
                      type="checkbox"
                      id="edit_require_screenshot_micro"
                      checked={editingMicroJob.require_screenshot}
                      onChange={(e) => setEditingMicroJob({ ...editingMicroJob, require_screenshot: e.target.checked })}
                      className="w-5 h-5 accent-indigo-600 rounded cursor-pointer"
                    />
                    <label htmlFor="edit_require_screenshot_micro" className="text-xs font-bold text-slate-300 cursor-pointer flex-1">
                      Require Screenshot Upload?
                    </label>
                  </div>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setEditingMicroJob(null)}
                      className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold py-3 px-4 rounded-xl transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingMicroJobEdit}
                      className="flex-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold py-3 px-4 rounded-xl transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {savingMicroJobEdit ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                      <span>Save Changes</span>
                    </button>
                  </div>
                </form>
              </div>
            )}

            <div className="space-y-4">
              <h3 className="text-lg font-bold text-white mt-8 mb-4">Existing Micro Jobs</h3>
              {microJobs.length === 0 ? (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-slate-500">No active micro jobs found.</div>
              ) : (
                microJobs.map((job) => {
                  const { cleanDescription, meta: jobMeta } = resolveJobDetails(job, microJobMetaMap);
                  return (
                    <div key={job.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg flex flex-col sm:flex-row gap-4 sm:items-center justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-bold text-slate-200">{job.title}</h4>
                          {job.require_screenshot ? (
                            <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider rounded bg-rose-500/10 text-rose-400 border border-rose-500/20">📸 Screenshot Required</span>
                          ) : (
                            <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider rounded bg-slate-800 text-slate-400">📝 Text Proof</span>
                          )}
                          {jobMeta.poster_id && (
                            <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/25">
                              User Post{jobMeta.poster_name ? `: ${jobMeta.poster_name}` : ''}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 mt-1.5">
                          <span className="inline-flex items-center gap-1"><Globe className="w-3.5 h-3.5 text-emerald-400" /> {jobMeta.region}</span>
                          <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5 text-emerald-400" /> {jobMeta.duration}</span>
                          <span className="tabular-nums">Limit: {jobMeta.max_workers} workers</span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1.5 line-clamp-2">{cleanDescription}</p>
                        {jobMeta.instructions && (
                          <p className="text-xs text-emerald-400/90 mt-1 line-clamp-1 flex items-center gap-1">
                            <ListChecks className="w-3.5 h-3.5 shrink-0" />
                            <span>{jobMeta.instructions}</span>
                          </p>
                        )}
                        <div className="flex items-center gap-3 mt-3">
                          <span className="text-sm font-black text-emerald-400 tabular-nums">৳{job.reward_amount}</span>
                          <span className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded ${job.status !== false ? 'bg-emerald-500/10 text-emerald-400' : 'bg-slate-800 text-slate-400'}`}>{job.status !== false ? 'Active' : 'Inactive'}</span>
                        </div>
                      </div>
                      <div className="flex sm:flex-col gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMicroJob({
                              id: job.id,
                              title: job.title || '',
                              description: cleanDescription || '',
                              instructions: jobMeta.instructions || '',
                              region: jobMeta.region || DEFAULT_MICRO_JOB_META.region,
                              duration: jobMeta.duration || DEFAULT_MICRO_JOB_META.duration,
                              max_workers: String(jobMeta.max_workers || DEFAULT_MICRO_JOB_META.max_workers),
                              reward_amount: String(job.reward_amount ?? ''),
                              require_screenshot: Boolean(job.require_screenshot),
                            });
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="flex-1 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 px-4 py-2 text-xs font-bold rounded-lg transition cursor-pointer"
                        >
                          Edit
                        </button>
                        <button 
                          onClick={async () => {
                            try {
                              const currentStatus = job.status !== false;
                              const nextStatus = !currentStatus;
                              const { error } = await supabase.from('micro_jobs').update({ status: nextStatus }).eq('id', job.id);
                              if (error) {
                                setMicroJobs(microJobs.map(j => j.id === job.id ? { ...j, status: nextStatus } : j));
                                showToast(`Micro Job is now ${nextStatus ? 'Active' : 'Inactive'}! (Please run SUPABASE_DAILY_JOBS.sql in Supabase SQL Editor)`, 'success');
                                return;
                              }
                              setMicroJobs(microJobs.map(j => j.id === job.id ? { ...j, status: nextStatus } : j));
                              showToast(`Micro Job is now ${nextStatus ? 'Active' : 'Inactive'}!`, 'success');
                            } catch (err: any) {
                              showToast('Error toggling status: ' + err.message, 'error');
                            }
                          }}
                          className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 px-4 py-2 text-xs font-bold rounded-lg transition cursor-pointer"
                        >Toggle Status</button>
                        <button 
                          onClick={async () => {
                            if(!confirm('Delete this job? All associated user submissions will also be deleted.')) return;
                            try {
                              await supabase.from('micro_job_submissions').delete().eq('job_id', job.id);
                              const { error } = await supabase.from('micro_jobs').delete().eq('id', job.id);
                              if (error) throw error;
                              
                              const nextMap = await deleteMicroJobMeta(job.id, microJobMetaMap);
                              setMicroJobMetaMap(nextMap);
                              setMicroJobs(microJobs.filter(j => j.id !== job.id));
                              if (editingMicroJob?.id === job.id) setEditingMicroJob(null);
                              showToast('Micro Job deleted successfully!', 'success');
                            } catch (err: any) {
                              showToast('Error deleting Micro Job: ' + err.message, 'error');
                            }
                          }}
                          className="flex-1 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 px-4 py-2 text-xs font-bold rounded-lg transition cursor-pointer"
                        >Delete</button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        

        {/* Tab 5.5: Daily Jobs */}
        {activeTab === 'daily_jobs' && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
              <h3 className="text-lg font-bold text-white mb-4">Add New Daily Job</h3>
              <form onSubmit={async (e) => {
                e.preventDefault();
                try {
                  let payload: any = { ...newDailyJob, reward_amount: Number(newDailyJob.reward_amount), status: true };
                  let { data, error } = await supabase.from('daily_jobs').insert([payload]).select();
                  
                  if (error && (error.message.includes('require_screenshot') || error.message.includes('status') || error.message.includes('schema cache'))) {
                    delete payload.require_screenshot;
                    delete payload.status;
                    const res = await supabase.from('daily_jobs').insert([payload]).select();
                    data = res.data;
                    error = res.error;
                  }

                  if (error) throw error;
                  if (data) {
                    setDailyJobs([data[0], ...dailyJobs]);
                    setNewDailyJob({ title: '', description: '', reward_amount: '', require_screenshot: false });
                    showToast('Daily Job created successfully!', 'success');
                  }
                } catch (err: any) {
                  showToast('Error: ' + err.message, 'error');
                }
              }} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-1">Title</label>
                  <input required value={newDailyJob.title} onChange={e => setNewDailyJob({...newDailyJob, title: e.target.value})} type="text" className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-200" placeholder="Enter daily job title" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-1">Description (Rules & Requirements)</label>
                  <textarea required value={newDailyJob.description} onChange={e => setNewDailyJob({...newDailyJob, description: e.target.value})} className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 min-h-[100px]" placeholder="Explain the task step by step..." />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-1">Reward Amount (৳)</label>
                  <input required value={newDailyJob.reward_amount} onChange={e => setNewDailyJob({...newDailyJob, reward_amount: e.target.value})} type="number" step="0.01" className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-200" placeholder="0.00" />
                </div>
                <div className="flex items-center gap-3 bg-slate-950 p-4 rounded-xl border border-slate-800">
                  <input
                    type="checkbox"
                    id="require_screenshot_daily"
                    checked={newDailyJob.require_screenshot}
                    onChange={e => setNewDailyJob({...newDailyJob, require_screenshot: e.target.checked})}
                    className="w-5 h-5 accent-amber-600 rounded cursor-pointer"
                  />
                  <label htmlFor="require_screenshot_daily" className="text-xs font-bold text-slate-300 cursor-pointer flex-1">
                    Require Screenshot Upload? (ইউজারকে কাজের প্রমাণ হিসেবে স্ক্রিনশট দিতেই হবে)
                  </label>
                </div>
                <button type="submit" className="w-full bg-amber-600 hover:bg-amber-500 text-white font-bold py-3 px-4 rounded-xl transition">Create Daily Job</button>
              </form>
            </div>

            {/* Pending Daily Job Submissions Direct Approval Section */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <span>📋 Pending Daily Job Submissions</span>
                  {submissions.filter(s => s.type === 'dailyjob' && s.status === 'Pending').length > 0 && (
                    <span className="px-2 py-0.5 text-xs font-extrabold bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded-full">
                      {submissions.filter(s => s.type === 'dailyjob' && s.status === 'Pending').length} Pending
                    </span>
                  )}
                </h3>
              </div>

              {submissions.filter(s => s.type === 'dailyjob' && s.status === 'Pending').length === 0 ? (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center text-slate-500 text-sm">
                  No pending daily job submissions right now.
                </div>
              ) : (
                submissions.filter(s => s.type === 'dailyjob' && s.status === 'Pending').map((sub) => {
                  let parsedCreds: any = sub.credentials_json;
                  try {
                    if (typeof parsedCreds === 'string') parsedCreds = JSON.parse(parsedCreds);
                  } catch (e) {}

                  return (
                    <div key={sub.id} className="bg-slate-900 border border-amber-500/30 rounded-2xl p-5 shadow-xl flex flex-col md:flex-row gap-5">
                      <div className="flex-1 space-y-3">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-1 text-[10px] uppercase font-black rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
                            Daily Job Submission
                          </span>
                          <span className="text-xs text-slate-500">{formatDateTime(sub.created_at)}</span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-950 p-3 rounded-xl border border-slate-800">
                          <div>
                            <p className="text-slate-500 font-bold">Submitted By:</p>
                            <p className="text-slate-200 font-bold">{sub.user?.fullName || 'N/A'}</p>
                            <p className="text-slate-400 font-mono text-[11px]">{sub.user?.email || 'N/A'}</p>
                          </div>
                          <div>
                            <p className="text-slate-500 font-bold">Reward Money:</p>
                            <p className="text-emerald-400 text-base font-black">৳{sub.price_at_submission}</p>
                          </div>
                        </div>

                        <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-2 text-xs">
                          <p className="font-bold text-amber-400">Job: {parsedCreds?.job_title || 'Daily Job'}</p>
                          <div>
                            <p className="text-[11px] text-slate-400 font-bold">Text Proof:</p>
                            <p className="font-mono text-emerald-400 bg-slate-900 p-2 rounded border border-slate-800 break-words">{parsedCreds?.proof || 'N/A'}</p>
                          </div>
                          {parsedCreds?.proof_image && (
                            <div>
                              <p className="text-[11px] text-slate-400 font-bold mb-1">Screenshot Proof:</p>
                              <img
                                src={parsedCreds.proof_image}
                                alt="Proof"
                                className="max-h-40 rounded-lg border border-slate-700 cursor-pointer hover:opacity-90"
                                onClick={() => setSelectedImageModal(parsedCreds.proof_image)}
                              />
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex md:flex-col justify-end gap-3 shrink-0 self-end md:self-center">
                        <button
                          disabled={actioningId === sub.id}
                          onClick={() => handleApproveSubmission(sub)}
                          className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-5 py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-50"
                        >
                          {actioningId === sub.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                          Approve (৳{sub.price_at_submission} Add)
                        </button>
                        <button
                          disabled={actioningId === sub.id}
                          onClick={() => handleRejectSubmission(sub)}
                          className="bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 font-bold px-5 py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-50"
                        >
                          <XCircle className="w-4 h-4" />
                          Reject
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="space-y-4">
              <h3 className="text-lg font-bold text-white mt-8 mb-4">Existing Daily Jobs</h3>
              {dailyJobs.length === 0 ? (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-slate-500">No active daily jobs found.</div>
              ) : (
                dailyJobs.map((job) => {
                  const { cleanDescription, meta: dailyMeta } = resolveJobDetails(job);
                  return (
                  <div key={job.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg flex flex-col sm:flex-row gap-4 sm:items-center justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-bold text-slate-200">{job.title}</h4>
                        {job.require_screenshot ? (
                          <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider rounded bg-rose-500/10 text-rose-400 border border-rose-500/20">📸 Screenshot Required</span>
                        ) : (
                          <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider rounded bg-slate-800 text-slate-400">📝 Text Proof</span>
                        )}
                        {dailyMeta.poster_id && (
                          <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/25">
                            User Post{dailyMeta.poster_name ? `: ${dailyMeta.poster_name}` : ''} · {dailyMeta.max_workers} Slots
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-1 line-clamp-2">{cleanDescription}</p>
                      <div className="flex items-center gap-3 mt-3">
                        <span className="text-sm font-black text-emerald-400">৳{job.reward_amount}</span>
                        <span className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded ${job.status ? 'bg-emerald-500/10 text-emerald-400' : 'bg-slate-800 text-slate-400'}`}>{job.status ? 'Active' : 'Inactive'}</span>
                      </div>
                    </div>
                    <div className="flex sm:flex-col gap-2 shrink-0">
                      <button 
                        onClick={async () => {
                          try {
                            const currentStatus = job.status !== false;
                            const nextStatus = !currentStatus;
                            const { error } = await supabase.from('daily_jobs').update({ status: nextStatus }).eq('id', job.id);
                            if (error) {
                              setDailyJobs(dailyJobs.map(j => j.id === job.id ? { ...j, status: nextStatus } : j));
                              showToast(`Daily Job is now ${nextStatus ? 'Active' : 'Inactive'}! (Run SUPABASE_DAILY_JOBS.sql in Supabase SQL Editor to sync schema)`, 'success');
                              return;
                            }
                            setDailyJobs(dailyJobs.map(j => j.id === job.id ? { ...j, status: nextStatus } : j));
                            showToast(`Daily Job is now ${nextStatus ? 'Active' : 'Inactive'}!`, 'success');
                          } catch (err: any) {
                            showToast('Error toggling status: ' + err.message, 'error');
                          }
                        }}
                        className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 px-4 py-2 text-xs font-bold rounded-lg transition"
                      >Toggle Status</button>
                      <button 
                        onClick={async () => {
                          if(!confirm('Delete this daily job? All associated user submissions will also be deleted.')) return;
                          try {
                            await supabase.from('daily_job_submissions').delete().eq('job_id', job.id);
                            const { error } = await supabase.from('daily_jobs').delete().eq('id', job.id);
                            if (error) throw error;
                            setDailyJobs(dailyJobs.filter(j => j.id !== job.id));
                            showToast('Daily Job deleted successfully!', 'success');
                          } catch (err: any) {
                            showToast('Error deleting Daily Job: ' + err.message, 'error');
                          }
                        }}
                        className="flex-1 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 border border-rose-500/20 px-4 py-2 text-xs font-bold rounded-lg transition"
                      >Delete Job</button>
                    </div>
                  </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Tab 6: Gift Codes */}
        {activeTab === 'gift_codes' && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl">
              <h2 className="text-xl font-bold text-white mb-6 flex items-center gap-2 border-b border-slate-800 pb-4">
                <Gift className="w-5 h-5 text-purple-400" />
                Create Gift Code
              </h2>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-2">Gift Code (Text)</label>
                  <input 
                    type="text"
                    value={newGiftCode.code}
                    onChange={(e) => setNewGiftCode({...newGiftCode, code: e.target.value})}
                    placeholder="Enter Gift Code"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-200 outline-none focus:border-purple-500 font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-2">Reward Amount (৳)</label>
                  <input 
                    type="number"
                    value={newGiftCode.reward_amount}
                    onChange={(e) => setNewGiftCode({...newGiftCode, reward_amount: e.target.value})}
                    placeholder="Enter amount"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-200 outline-none focus:border-purple-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-2">Max Uses</label>
                  <input 
                    type="number"
                    value={newGiftCode.max_uses}
                    onChange={(e) => setNewGiftCode({...newGiftCode, max_uses: e.target.value})}
                    placeholder="Enter max uses"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-200 outline-none focus:border-purple-500 font-mono"
                  />
                </div>
              </div>
              
              <button 
                onClick={async () => {
                  if (!newGiftCode.code || !newGiftCode.reward_amount || !newGiftCode.max_uses) {
                    return showToast('Please fill all fields', 'error');
                  }
                  try {
                    const { data, error } = await supabase.from('gift_codes').insert({
                      code: newGiftCode.code.toUpperCase(),
                      reward_amount: Number(newGiftCode.reward_amount),
                      max_uses: Number(newGiftCode.max_uses),
                      current_uses: 0
                    }).select().single();
                    
                    if (error) throw error;
                    
                    setGiftCodes([data, ...giftCodes]);
                    setNewGiftCode({ code: '', reward_amount: '', max_uses: '1' });
                    showToast('Gift Code created successfully!', 'success');
                  } catch (err: any) {
                    showToast('Error creating Gift Code: ' + err.message, 'error');
                  }
                }}
                className="bg-purple-600 hover:bg-purple-700 text-white font-bold py-3 px-6 rounded-xl shadow-lg transition active:scale-95 text-sm"
              >
                Create Code
              </button>
            </div>

            <div className="space-y-4">
              <h3 className="text-lg font-bold text-slate-200 ml-2">Generated Gift Codes</h3>
              {giftCodes.length === 0 ? (
                 <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center">
                   <p className="text-slate-500 font-medium">No Gift Codes created yet.</p>
                 </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {giftCodes.map((gc) => (
                    <div key={gc.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg relative overflow-hidden">
                      <div className="absolute top-0 right-0 p-3">
                        <span className="text-[10px] font-black uppercase text-purple-400 bg-purple-500/10 px-2 py-1 rounded">
                          {gc.current_uses} / {gc.max_uses} claimed
                        </span>
                      </div>
                      <div className="mt-2">
                        <h4 className="font-mono text-xl font-black text-slate-200">{gc.code}</h4>
                        <p className="text-sm text-slate-400 mt-1 font-bold text-emerald-400">Reward: ৳{gc.reward_amount}</p>
                      </div>
                      <div className="mt-4 border-t border-slate-800 pt-3">
                        <button 
                          onClick={async () => {
                            if(!confirm('Delete this gift code?')) return;
                            try {
                              const { error } = await supabase.from('gift_codes').delete().eq('id', gc.id);
                              if (error) throw error;
                              setGiftCodes(giftCodes.filter(g => g.id !== gc.id));
                              showToast('Gift code deleted!', 'success');
                            } catch (err: any) {
                              showToast('Error: ' + err.message, 'error');
                            }
                          }}
                          className="text-xs text-rose-400 hover:text-rose-300 font-bold"
                        >Delete Code</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 7: Page Rules */}
        {activeTab === 'page_rules' && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl">
              <h2 className="text-xl font-bold text-white mb-6 flex items-center gap-2 border-b border-slate-800 pb-4">
                <FileText className="w-5 h-5 text-indigo-400" />
                Sell Page Rules & Notices
              </h2>
              
              <div className="space-y-6">
                <div>
                  <label className="block text-sm font-bold text-slate-300 mb-2">Gmail Sell Page Rules</label>
                  <textarea 
                    rows={4}
                    value={pageRules.gmail} 
                    onChange={e => setPageRules({...pageRules, gmail: e.target.value})}
                    placeholder="Enter the rules for the Gmail sell page..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-4 text-sm text-slate-200 focus:border-indigo-500 outline-none transition"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-bold text-slate-300 mb-2">Facebook Sell Page Rules</label>
                  <textarea 
                    rows={4}
                    value={pageRules.facebook} 
                    onChange={e => setPageRules({...pageRules, facebook: e.target.value})}
                    placeholder="Enter the rules for the Facebook sell page..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-4 text-sm text-slate-200 focus:border-indigo-500 outline-none transition"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-bold text-slate-300 mb-2">Instagram Sell Page Rules</label>
                  <textarea 
                    rows={4}
                    value={pageRules.instagram} 
                    onChange={e => setPageRules({...pageRules, instagram: e.target.value})}
                    placeholder="Enter the rules for the Instagram sell page..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-4 text-sm text-slate-200 focus:border-indigo-500 outline-none transition"
                  />
                </div>

                <div className="flex justify-end pt-4 border-t border-slate-800">
                  <button
                    onClick={savePageRules}
                    disabled={savingRules}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 px-8 rounded-xl shadow-lg transition flex items-center gap-2 active:scale-95 disabled:opacity-50"
                  >
                    {savingRules ? <Loader2 className="w-5 h-5 animate-spin" /> : <Settings className="w-5 h-5" />}
                    {savingRules ? 'Saving...' : 'Save Rules'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab: Daily Target & Lucky Spin */}
        {activeTab === 'targets_spin' && (
          <TargetsAndSpinAdmin
            dailyTargets={dailyTargetsConfig}
            onChangeTargets={setDailyTargetsConfig}
            onSaveTargets={handleSaveDailyTargets}
            savingTargets={savingDailyTargets}
            spinConfig={luckySpinConfig}
            onChangeSpinConfig={setLuckySpinConfig}
            onSaveSpinConfig={handleSaveLuckySpin}
            savingSpin={savingLuckySpin}
          />
        )}

        {/* Tab: Deposits */}
        {activeTab === 'deposits' && (
          <DepositAdminPanel
            depositSettings={depositSettings}
            onChangeSettings={setDepositSettings}
            onSaveSettings={handleSaveDepositSettings}
            savingSettings={savingDepositSettings}
            deposits={deposits}
            onApproveDeposit={handleApproveDeposit}
            onRejectDeposit={handleRejectDeposit}
            actioningId={actioningId}
          />
        )}

        {/* Tab: Verification Fee (Add Fee) */}
        {activeTab === 'verification_fee' && (
          <VerificationFeeAdminPanel
            config={verificationFeeConfig}
            onChangeConfig={setVerificationFeeConfig}
            onSaveConfig={handleSaveVerificationFeeConfig}
            savingConfig={savingVerificationFeeConfig}
            requests={verificationFeeRequests}
            onApproveRequest={handleApproveVerificationFee}
            onRejectRequest={handleRejectVerificationFee}
            actioningId={actioningId}
          />
        )}

        {/* Tab: Referrals Verification & Approval */}
        {activeTab === 'referrals' && (
          <ReferralsAdminPanel
            referrals={referralsList}
            defaultBonus={Number(settings?.referral_bonus || 5.0)}
            requiredGmailCount={referralRulesConfig.required_approved_count}
            referralRules={referralRulesConfig}
            onChangeReferralRules={setReferralRulesConfig}
            onSaveReferralRules={handleSaveReferralRules}
            savingRules={savingReferralRules}
            onApproveReferral={handleApproveReferral}
            onExpireReferral={handleExpireReferral}
            actioningId={actioningId}
            onRefresh={() => fetchReferralsData()}
          />
        )}

        {/* Tab: Telegram Bot & Notification Manager */}
        {activeTab === 'telegram' && <TelegramAdminPanel />}

        {/* Tab: Mandatory Channels (Force Subscribe) */}
        {activeTab === 'mandatory_channels' && <MandatoryChannelsAdminPanel />}

      </div>

      {/* Edit Wallet Balance Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4 relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1 bg-indigo-500"></div>
            
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Edit2 className="w-5 h-5 text-indigo-400" />
                Edit Wallet Balance
              </h3>
              <button onClick={() => setEditingUser(null)} className="text-slate-400 hover:text-slate-200">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-850/50 text-left space-y-1">
              <p className="text-xs text-slate-400 font-bold">User: <span className="text-slate-200">{editingUser.full_name || 'N/A'}</span></p>
              <p className="text-xs text-slate-400 font-bold">Email: <span className="text-slate-200 font-mono">{editingUser.email}</span></p>
              <p className="text-xs text-slate-400 font-bold">Current Balance: <span className="text-emerald-400">৳{editingUser.wallet_balance}</span></p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-400 mb-1.5 uppercase tracking-wider">New Wallet Balance (৳)</label>
              <input
                type="number"
                step="0.01"
                value={editBalanceValue}
                onChange={(e) => setEditBalanceValue(e.target.value)}
                placeholder="Enter balance"
                className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-4 py-3 text-slate-200 text-sm font-bold outline-none transition"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => setEditingUser(null)}
                className="bg-slate-800 hover:bg-slate-750 text-slate-300 border border-slate-700/50 py-3 rounded-xl text-xs font-black transition active:scale-[0.98]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleSaveBalance}
                className="bg-indigo-600 hover:bg-indigo-500 text-white py-3 rounded-xl text-xs font-black transition active:scale-[0.98] flex items-center justify-center gap-1.5 shadow-md shadow-indigo-600/10"
              >
                {actionLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save Balance
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View User Details Modal */}
      {viewingUserDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 max-w-lg w-full shadow-2xl space-y-6 relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1 bg-indigo-500"></div>
            
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <User className="w-5 h-5 text-indigo-400" />
                User Profile Details
              </h3>
              <button onClick={() => setViewingUserDetails(null)} className="text-slate-400 hover:text-slate-200">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* User Bio Card */}
            <div className="bg-slate-950/50 p-4 rounded-xl border border-slate-800 space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-indigo-400 font-bold text-base">
                  {viewingUserDetails.full_name ? viewingUserDetails.full_name[0].toUpperCase() : <User className="w-5 h-5" />}
                </div>
                <div>
                  <h4 className="font-extrabold text-slate-100">{viewingUserDetails.full_name || 'N/A'}</h4>
                  <p className="text-xs text-slate-400 font-mono">{viewingUserDetails.email}</p>
                </div>
              </div>
              
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 text-xs border-t border-slate-850/50">
                <div>
                  <p className="text-slate-500 font-bold">Role</p>
                  <p className="text-slate-200 font-black uppercase text-[10px] mt-0.5">{viewingUserDetails.role || 'User'}</p>
                </div>
                <div>
                  <p className="text-slate-500 font-bold">Status</p>
                  <p className={`font-black text-[10px] mt-0.5 ${viewingUserDetails.is_blocked ? 'text-rose-400' : 'text-emerald-400'}`}>
                    {viewingUserDetails.is_blocked ? 'Blocked' : 'Active'}
                  </p>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <p className="text-slate-500 font-bold">Last IP Address</p>
                  {(() => {
                    const modalPresence = getUserPresence(viewingUserDetails.last_seen_at, presenceNow);
                    return (
                      <div className="inline-flex items-center gap-2 mt-0.5">
                        {viewingUserDetails.last_ip ? (
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(viewingUserDetails.last_ip);
                              showToast(`IP copied: ${viewingUserDetails.last_ip}`, 'success');
                            }}
                            className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200 font-mono font-bold text-[11px]"
                          >
                            <Globe className="w-3 h-3 text-cyan-400" />
                            {viewingUserDetails.last_ip}
                          </button>
                        ) : (
                          <p className="text-slate-500 font-semibold text-[11px]">Not recorded yet</p>
                        )}
                        {modalPresence.status === 'online' && (
                          <span
                            title="অনলাইনে আছেন (Active now)"
                            className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.95)] animate-pulse shrink-0"
                          />
                        )}
                        {modalPresence.status === 'recent' && modalPresence.label && (
                          <span
                            title={`${modalPresence.label} আগে অফলাইন হয়েছেন`}
                            className="px-1.5 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 font-mono text-[10px] font-black leading-none tabular-nums shrink-0"
                          >
                            {modalPresence.label}
                          </span>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>

            {/* Performance / System Stats */}
            <div className="space-y-3">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-500">Activity Statistics</h4>
              
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-950/30 p-3.5 rounded-xl border border-slate-850/50">
                  <p className="text-[10px] text-slate-500 font-bold">Registration Date</p>
                  <p className="text-xs text-slate-300 font-extrabold mt-1">{formatDateTime(viewingUserDetails.createdAt)}</p>
                </div>
                <div className="bg-slate-950/30 p-3.5 rounded-xl border border-slate-850/50">
                  <p className="text-[10px] text-slate-500 font-bold">Current Balance</p>
                  <p className="text-sm text-emerald-400 font-black mt-1">৳{viewingUserDetails.wallet_balance}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-950/30 p-3.5 rounded-xl border border-slate-850/50">
                  <p className="text-[10px] text-slate-500 font-bold">Account Submissions</p>
                  <p className="text-xs text-slate-300 font-extrabold mt-1">
                    {viewingUserDetails.totalSubmissions} <span className="text-slate-500 font-medium">({viewingUserDetails.approvedSubmissions} approved)</span>
                  </p>
                </div>
                <div className="bg-slate-950/30 p-3.5 rounded-xl border border-slate-850/50">
                  <p className="text-[10px] text-slate-500 font-bold">Total Withdrawals</p>
                  <p className="text-xs text-slate-300 font-extrabold mt-1">
                    {viewingUserDetails.totalWithdrawals} <span className="text-slate-500 font-medium">({viewingUserDetails.approvedWithdrawals} paid)</span>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-indigo-500/5 p-3.5 rounded-xl border border-indigo-500/10 flex justify-between items-center">
                  <span className="text-xs font-bold text-slate-400">Success Rate</span>
                  <span
                    className={`text-sm font-black ${
                      viewingUserDetails.successRate === null
                        ? 'text-slate-400'
                        : viewingUserDetails.successRate >= autoBanConfig.min_success_rate
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {viewingUserDetails.successRate !== null
                      ? `${viewingUserDetails.successRate}%`
                      : 'N/A'}
                  </span>
                </div>
                <div className="bg-indigo-500/5 p-3.5 rounded-xl border border-indigo-500/10 flex justify-between items-center">
                  <span className="text-xs font-bold text-slate-400">Total Paid</span>
                  <span className="text-sm font-black text-indigo-400">৳{viewingUserDetails.totalWithdrawnAmount}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-emerald-500/10 p-3.5 rounded-xl border border-emerald-500/20 flex justify-between items-center">
                  <span className="text-xs font-bold text-emerald-300">Active Referrals</span>
                  <span className="text-sm font-black text-emerald-400">{viewingUserDetails.activeReferrals || 0}</span>
                </div>
                <div className="bg-amber-500/10 p-3.5 rounded-xl border border-amber-500/20 flex justify-between items-center">
                  <span className="text-xs font-bold text-amber-300">Pending Referrals</span>
                  <span className="text-sm font-black text-amber-400">{viewingUserDetails.pendingReferrals || 0}</span>
                </div>
              </div>
            </div>

            <div className="pt-2">
              <button
                onClick={() => setViewingUserDetails(null)}
                className="w-full bg-slate-800 hover:bg-slate-750 text-slate-200 py-3 rounded-xl text-xs font-black transition active:scale-[0.98]"
              >
                Close Details
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Generated Sheet Modal (Make Sheet / Copy Sheet / Google Sheets) */}
      {showSheetModal && (() => {
        const sheet = buildSheetPayload();
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6 max-w-3xl w-full shadow-2xl space-y-4 relative overflow-hidden">
              <div className="absolute top-0 left-0 right-0 h-1 bg-emerald-500"></div>

              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-black text-white flex items-center gap-2">
                    <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
                    Generated Sheet ({sheet.rows.length}টি রো)
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    সরাসরি Google Sheets-এ পাঠান অথবা Copy Sheet দিয়ে Paste করুন।
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSheetModal(false)}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 bg-slate-950/60 border border-slate-800 px-3.5 py-2.5 rounded-xl">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={sheetIncludeHeaders}
                    onChange={(e) => setSheetIncludeHeaders(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-900 text-emerald-500 focus:ring-0"
                  />
                  হেডার রো সহ কপি করুন (Include Headers)
                </label>
                <span className="text-[11px] font-bold text-emerald-400">
                  {sheet.headers.join(' | ')}
                </span>
              </div>

              <div className="max-h-72 overflow-auto rounded-xl border border-slate-800 bg-slate-950">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-900 sticky top-0 border-b border-slate-800">
                    <tr>
                      <th className="px-3 py-2 text-slate-500 font-bold w-10">#</th>
                      {sheet.headers.map((h, i) => (
                        <th key={i} className="px-3 py-2 text-emerald-400 font-black whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 font-mono">
                    {sheet.rows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-slate-900/60">
                        <td className="px-3 py-2 text-slate-500">{rIdx + 1}</td>
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="px-3 py-2 text-slate-200 max-w-[240px] truncate">
                            {cell || '-'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleCopySheet}
                  className="flex-1 min-w-[140px] bg-amber-500 hover:bg-amber-400 text-slate-950 font-black py-2.5 px-4 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition"
                >
                  <Copy className="w-4 h-4" />
                  {copiedSheet ? 'Sheet Copied! (কপি হয়েছে)' : 'Copy Sheet (সিড কপি)'}
                </button>
                <a
                  href="https://sheets.new"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    copyTextSafely(sheet.tsv);
                    setCopiedSheet(true);
                    showToast('সিড কপি হয়েছে! নতুন Google Sheet খুললে Paste করুন', 'success');
                  }}
                  className="flex-1 min-w-[160px] bg-emerald-600 hover:bg-emerald-500 text-white font-black py-2.5 px-4 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition"
                >
                  <ExternalLink className="w-4 h-4" />
                  Send to Google Sheets
                </a>
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold py-2.5 px-4 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition"
                >
                  <Download className="w-4 h-4" />
                  Download CSV
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Screenshot Lightbox Modal */}
      {selectedImageModal && (
        <div 
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 cursor-zoom-out"
          onClick={() => setSelectedImageModal(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh] bg-slate-900 rounded-2xl p-2 border border-slate-700 shadow-2xl">
            <img 
              src={selectedImageModal} 
              alt="Full Size Screenshot Proof" 
              className="max-w-full max-h-[85vh] object-contain rounded-xl"
            />
            <button 
              className="absolute -top-3 -right-3 bg-slate-800 hover:bg-slate-700 text-white p-2 rounded-full shadow-lg border border-slate-600 transition"
              onClick={() => setSelectedImageModal(null)}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Floating Modern Success Toast Overlay */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 border border-emerald-500/30 text-emerald-400 px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 animate-in fade-in slide-in-from-bottom-4 duration-300">
          <div className="w-5 h-5 rounded-full bg-emerald-500/10 flex items-center justify-center">
            <Check className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <span className="text-sm font-bold text-slate-200">{toast.message}</span>
        </div>
      )}
    </div>
  );
}
