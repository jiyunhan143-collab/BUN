import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { CheckCircle2, Clock, LogIn, PackagePlus, Search, Trash2 } from 'lucide-react';
import { db } from '../firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import {
  MAX_CATEGORY_LENGTH,
  MAX_FOUND_LOCATION_LENGTH,
  MAX_ITEM_NAME_LENGTH,
  validateLostItemInput,
  type LostItemRecord,
  type LostItemStatus,
} from '../lib/lostItemSchema';

type StatusFilter = '전체' | LostItemStatus;

interface LostItemManagerProps {
  user: User | null;
  authReady: boolean;
  isSigningIn: boolean;
  authError: string | null;
  onSignIn: () => void;
  onSummaryChange: (summary: { total: number; inCustody: number; returned: number }) => void;
}

const CATEGORY_SUGGESTIONS = [
  '지갑·카드',
  '전자기기',
  '가방·의류',
  '열쇠·액세서리',
  '신분증·서류',
  '생활용품',
  '기타',
];

function formatTimestamp(ms: number): string {
  if (!ms) return '-';
  const date = new Date(ms);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

export function LostItemManager({
  user,
  authReady,
  isSigningIn,
  authError,
  onSignIn,
  onSummaryChange,
}: LostItemManagerProps) {
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState('');
  const [foundLocation, setFoundLocation] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [items, setItems] = useState<LostItemRecord[]>([]);
  const [isLoadingItems, setIsLoadingItems] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('전체');
  const [searchQuery, setSearchQuery] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  const uid = user?.uid ?? null;

  useEffect(() => {
    if (!authReady || !uid) {
      setItems([]);
      setIsLoadingItems(false);
      onSummaryChange({ total: 0, inCustody: 0, returned: 0 });
      return;
    }

    setIsLoadingItems(true);
    const collectionPath = 'lostItems';
    const itemsQuery = query(
      collection(db, collectionPath),
      where('ownerId', '==', uid),
      limit(100),
    );

    const unsubscribe = onSnapshot(
      itemsQuery,
      (snapshot) => {
        const loaded: LostItemRecord[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data() as {
            ownerId: string;
            itemName: string;
            category: string;
            foundLocation: string;
            status: LostItemStatus;
            createdAt?: Timestamp | null;
            updatedAt?: Timestamp | null;
          };
          return {
            id: docSnap.id,
            ownerId: data.ownerId,
            itemName: data.itemName,
            category: data.category,
            foundLocation: data.foundLocation,
            status: data.status,
            createdAtMs: data.createdAt ? data.createdAt.toMillis() : Date.now(),
            updatedAtMs: data.updatedAt ? data.updatedAt.toMillis() : Date.now(),
          };
        });

        loaded.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setItems(loaded);
        setIsLoadingItems(false);

        const inCustody = loaded.filter((item) => item.status === '보관중').length;
        const returned = loaded.filter((item) => item.status === '반환 완료').length;
        onSummaryChange({
          total: loaded.length,
          inCustody,
          returned,
        });
      },
      (error) => {
        setIsLoadingItems(false);
        try {
          handleFirestoreError(error, OperationType.LIST, collectionPath);
        } catch (wrappedError) {
          setFatalError(
            wrappedError instanceof Error ? wrappedError : new Error(String(wrappedError)),
          );
        }
      },
    );

    return unsubscribe;
  }, [authReady, uid, onSummaryChange]);

  const filteredItems = useMemo(() => {
    const normalizedSearch = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== '전체' && item.status !== statusFilter) {
        return false;
      }
      if (!normalizedSearch) {
        return true;
      }
      return (
        item.itemName.toLowerCase().includes(normalizedSearch) ||
        item.category.toLowerCase().includes(normalizedSearch) ||
        item.foundLocation.toLowerCase().includes(normalizedSearch)
      );
    });
  }, [items, statusFilter, searchQuery]);

  const handleRegister = async (event: FormEvent) => {
    event.preventDefault();
    if (!user) {
      setFormError('등록하려면 먼저 Google 계정으로 로그인해 주세요.');
      return;
    }

    const validation = validateLostItemInput({ itemName, category, foundLocation });
    if (!validation.valid) {
      setFormError(validation.message);
      return;
    }

    setFormError(null);
    setIsSubmitting(true);

    const collectionPath = 'lostItems';
    try {
      await addDoc(collection(db, collectionPath), {
        ownerId: user.uid,
        itemName: validation.sanitized.itemName,
        category: validation.sanitized.category,
        foundLocation: validation.sanitized.foundLocation,
        status: '보관중',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setItemName('');
      setCategory('');
      setFoundLocation('');
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.CREATE, collectionPath);
      } catch (wrappedError) {
        setFatalError(
          wrappedError instanceof Error ? wrappedError : new Error(String(wrappedError)),
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMarkReturned = async (itemId: string) => {
    if (!user) return;
    setUpdatingId(itemId);
    const docPath = `lostItems/${itemId}`;
    try {
      await updateDoc(doc(db, 'lostItems', itemId), {
        status: '반환 완료',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.UPDATE, docPath);
      } catch (wrappedError) {
        setFatalError(
          wrappedError instanceof Error ? wrappedError : new Error(String(wrappedError)),
        );
      }
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    if (!user) return;
    setUpdatingId(itemId);
    const docPath = `lostItems/${itemId}`;
    try {
      await deleteDoc(doc(db, 'lostItems', itemId));
      setConfirmDeleteId(null);
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.DELETE, docPath);
      } catch (wrappedError) {
        setFatalError(
          wrappedError instanceof Error ? wrappedError : new Error(String(wrappedError)),
        );
      }
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <section
        id="register-section"
        aria-labelledby="register-heading"
        className="bg-white border border-slate-200 rounded-xl p-6"
      >
        <div className="pb-5 border-b border-slate-100">
          <h2 id="register-heading" className="text-lg font-semibold text-slate-900">
            분실물 등록
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            습득한 물품 정보를 입력해 Firestore 보관 목록에 등록합니다. 초기 상태는 ‘보관중’으로 저장됩니다.
          </p>
        </div>

        <form onSubmit={handleRegister} className="mt-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="item-name" className="block text-sm font-medium text-slate-700 mb-1.5">
                물품명
              </label>
              <input
                id="item-name"
                type="text"
                maxLength={MAX_ITEM_NAME_LENGTH}
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="예: 검정색 가죽 지갑"
                disabled={!user || isSubmitting}
                className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900 disabled:bg-slate-50 disabled:text-slate-400 transition-colors"
              />
            </div>

            <div>
              <label htmlFor="item-category" className="block text-sm font-medium text-slate-700 mb-1.5">
                분류
              </label>
              <input
                id="item-category"
                type="text"
                list="category-suggestions"
                maxLength={MAX_CATEGORY_LENGTH}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="예: 지갑·카드"
                disabled={!user || isSubmitting}
                className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900 disabled:bg-slate-50 disabled:text-slate-400 transition-colors"
              />
              <datalist id="category-suggestions">
                {CATEGORY_SUGGESTIONS.map((suggestion) => (
                  <option key={suggestion} value={suggestion} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="found-location" className="block text-sm font-medium text-slate-700 mb-1.5">
                발견 장소
              </label>
              <input
                id="found-location"
                type="text"
                maxLength={MAX_FOUND_LOCATION_LENGTH}
                value={foundLocation}
                onChange={(e) => setFoundLocation(e.target.value)}
                placeholder="예: 본관 1층 로비"
                disabled={!user || isSubmitting}
                className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900 disabled:bg-slate-50 disabled:text-slate-400 transition-colors"
              />
            </div>
          </div>

          {formError && (
            <p role="alert" className="mt-3 text-sm text-red-600">
              {formError}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            {!user && authReady ? (
              <p className="text-xs text-slate-500">
                Firestore 저장 및 목록 관리를 위해 Google 로그인이 필요합니다.
              </p>
            ) : (
              <span className="text-xs text-slate-500">
                등록 즉시 ‘보관중’ 상태로 Firebase Firestore에 저장됩니다.
              </span>
            )}

            <button
              type="submit"
              disabled={!user || isSubmitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <PackagePlus className="w-4 h-4" aria-hidden="true" />
              {isSubmitting ? '등록 중...' : '등록하기'}
            </button>
          </div>
        </form>
      </section>

      <section
        id="list-section"
        aria-labelledby="list-heading"
        className="bg-white border border-slate-200 rounded-xl p-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h2 id="list-heading" className="text-lg font-semibold text-slate-900">
              분실물 보관 목록
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              물품 반환 시 [반환 완료] 버튼을 눌러 상태를 변경할 수 있습니다.
            </p>
          </div>

          {user && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(['전체', '보관중', '반환 완료'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setStatusFilter(tab)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      statusFilter === tab
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {!authReady ? (
          <div className="py-10 space-y-3" aria-label="인증 상태 확인 중">
            <div className="h-10 bg-slate-100 rounded-lg animate-pulse" />
            <div className="h-10 bg-slate-100 rounded-lg animate-pulse" />
            <div className="h-10 bg-slate-100 rounded-lg animate-pulse" />
          </div>
        ) : !user ? (
          <div className="py-10 text-center">
            <p className="text-sm font-medium text-slate-900">
              Google 로그인 후 분실물 목록을 조회하고 관리할 수 있습니다.
            </p>
            <p className="mt-1 text-sm text-slate-500">
              등록한 분실물은 로그인한 계정의 Firebase Firestore 보관함에 안전하게 저장됩니다.
            </p>
            {authError && (
              <p role="alert" className="mt-3 text-sm text-red-600">
                {authError}
              </p>
            )}
            <button
              type="button"
              onClick={onSignIn}
              disabled={isSigningIn}
              className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              {isSigningIn ? '로그인 중...' : 'Google 계정으로 로그인'}
            </button>
          </div>
        ) : (
          <>
            <div className="mt-4 mb-4">
              <div className="relative">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="물품명, 분류, 발견 장소로 검색"
                  aria-label="분실물 목록 검색"
                  className="w-full pl-10 pr-4 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-slate-900 transition-colors"
                />
              </div>
            </div>

            {isLoadingItems ? (
              <div className="py-6 space-y-3" aria-label="목록 불러오는 중">
                <div className="h-11 bg-slate-100 rounded-lg animate-pulse" />
                <div className="h-11 bg-slate-100 rounded-lg animate-pulse" />
                <div className="h-11 bg-slate-100 rounded-lg animate-pulse" />
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-slate-200 rounded-lg">
                <p className="text-sm font-medium text-slate-700">
                  {items.length === 0
                    ? '등록된 분실물이 없습니다.'
                    : '검색 조건에 일치하는 분실물이 없습니다.'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {items.length === 0
                    ? '위 분실물 등록 양식에서 첫 물품을 등록해 보세요.'
                    : '검색어나 상태 필터를 변경해 보세요.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto -mx-6 px-6">
                <table className="w-full text-left border-collapse min-w-[640px]">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                      <th className="py-3 pr-4">물품명</th>
                      <th className="py-3 px-3">분류</th>
                      <th className="py-3 px-3">발견 장소</th>
                      <th className="py-3 px-3">등록일시</th>
                      <th className="py-3 px-3">상태</th>
                      <th className="py-3 pl-3 text-right">관리</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredItems.map((item) => {
                      const isReturned = item.status === '반환 완료';
                      const isBusy = updatingId === item.id;
                      const isConfirmingDelete = confirmDeleteId === item.id;

                      return (
                        <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 pr-4 font-medium text-slate-900">
                            {item.itemName}
                          </td>
                          <td className="py-3.5 px-3 text-slate-600">{item.category}</td>
                          <td className="py-3.5 px-3 text-slate-600">{item.foundLocation}</td>
                          <td className="py-3.5 px-3 font-mono-tabular text-xs text-slate-500 whitespace-nowrap">
                            {formatTimestamp(item.createdAtMs)}
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            {isReturned ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                                반환 완료
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                                <Clock className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                                보관중
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-2">
                              {!isReturned ? (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleMarkReturned(item.id)}
                                  className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  {isBusy ? '처리 중...' : '반환 완료'}
                                </button>
                              ) : (
                                <span className="text-xs text-slate-400">처리 완료</span>
                              )}

                              {isConfirmingDelete ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleDeleteItem(item.id)}
                                    className="px-2 py-1 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded transition-colors cursor-pointer"
                                  >
                                    삭제
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 rounded transition-colors cursor-pointer"
                                  >
                                    취소
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(item.id)}
                                  aria-label={`${item.itemName} 삭제`}
                                  className="p-1.5 text-slate-400 hover:text-red-600 rounded transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
