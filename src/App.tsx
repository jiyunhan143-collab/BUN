import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { LogIn, LogOut } from 'lucide-react';
import { auth, googleProvider } from './firebase';
import { LostItemManager } from './components/LostItemManager';
import { StorageDeadlineCalculator } from './components/StorageDeadlineCalculator';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [summary, setSummary] = useState({ total: 0, inCustody: 0, returned: 0 });

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const handleSignIn = async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const message = error instanceof Error ? error.message : '로그인에 실패했습니다.';
      if (!message.includes('popup-closed-by-user')) {
        setAuthError('Google 로그인 중 문제가 발생했습니다. 팝업 차단 설정을 확인해 주세요.');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleSummaryChange = useCallback(
    (next: { total: number; inCustody: number; returned: number }) => {
      setSummary(next);
    },
    [],
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-display"
          >
            분실물 보관대장
          </a>

          <nav
            aria-label="주요 섹션 이동"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <a
              href="#calculator-section"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              보관 기한 계산기
            </a>
            <a
              href="#register-section"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              분실물 등록
            </a>
            <a
              href="#list-section"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              보관 목록
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {!authReady ? (
              <span className="text-xs text-slate-400 whitespace-nowrap shrink-0">확인 중</span>
            ) : user ? (
              <div className="flex items-center gap-3">
                <span className="hidden sm:inline text-xs text-slate-600 max-w-[180px] truncate">
                  {user.email}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  로그아웃
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                disabled={isSigningIn}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                {isSigningIn ? '로그인 중...' : 'Google 로그인'}
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-slate-200">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              습득물 보관 기한 판정 및 반환 관리
            </h1>
            <p className="mt-2 text-sm sm:text-base text-slate-600 max-w-2xl">
              습득일과 기준일을 바탕으로 이관 여부를 계산하고, 등록된 분실물의 보관 및 반환 상태를 실시간으로 관리합니다.
            </p>
          </div>

          <dl className="grid grid-cols-3 gap-6 sm:gap-8 shrink-0">
            <div>
              <dt className="text-xs text-slate-500">전체 등록</dt>
              <dd className="mt-1 text-2xl font-bold font-mono-tabular text-slate-900">
                {user ? summary.total : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">보관중</dt>
              <dd className="mt-1 text-2xl font-bold font-mono-tabular text-amber-700">
                {user ? summary.inCustody : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">반환 완료</dt>
              <dd className="mt-1 text-2xl font-bold font-mono-tabular text-emerald-700">
                {user ? summary.returned : '—'}
              </dd>
            </div>
          </dl>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5">
            <StorageDeadlineCalculator />
          </div>
          <div className="lg:col-span-7">
            <LostItemManager
              user={user}
              authReady={authReady}
              isSigningIn={isSigningIn}
              authError={authError}
              onSignIn={handleSignIn}
              onSummaryChange={handleSummaryChange}
            />
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>분실물 보관·반환 관리대장</span>
          <span>Firebase Firestore 실시간 저장 지원</span>
        </div>
      </footer>
    </div>
  );
}
