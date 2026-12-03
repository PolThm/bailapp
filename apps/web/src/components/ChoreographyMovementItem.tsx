import { useState, useRef, useEffect, useLayoutEffect } from 'react';
import {
  MoreVertical,
  Trash2,
  Copy,
  Palette,
  Clipboard,
  Clock,
  PlayCircle,
  Video,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { ChoreographyMovement, MentionType, DanceStyle, MovementVideo } from '@/types';
import { ConfirmationModal } from '@/components/ConfirmationModal';
import { MentionSuggestionsModal } from '@/components/MentionSuggestionsModal';
import { MovementVideoModal, MovementVideoPlayerModal } from '@/components/MovementVideo';
import { PhrasesCountBadge, PhrasesCountModal } from '@/components/PhrasesCount';
import { Textarea } from '@/components/ui/textarea';
import { useChoreographies } from '@/context/ChoreographiesContext';
import movementListEN from '@/data/movementLists/movementListEN.json';
import movementListES from '@/data/movementLists/movementListES.json';
import movementListFR from '@/data/movementLists/movementListFR.json';
import movementListIT from '@/data/movementLists/movementListIT.json';
import { useFigures } from '@/hooks/useFigures';
import { changeMovementColor } from '@/hooks/useMovementColor';

// Map language codes to their corresponding movement lists
const MOVEMENT_LISTS = {
  en: movementListEN,
  es: movementListES,
  fr: movementListFR,
  it: movementListIT,
} as const;

interface ChoreographyMovementItemProps {
  movement: ChoreographyMovement;
  isDragging?: boolean;
  isEditing: boolean;
  danceStyle?: DanceStyle;
  onStartEdit: () => void;
  onEndEdit: (name: string, mentionId?: string, mentionType?: MentionType) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onCopy?: () => void;
  onColorChange?: () => void;
  onPhrasesCountChange?: (phrasesCount: number | undefined) => void;
  onVideoChange?: (video: MovementVideo | undefined) => void;
  isReadOnly?: boolean;
  currentChoreographyId?: string; // ID of the current choreography to exclude from mentions
  ownerId?: string | null; // Owner ID of the current choreography (for shared choreographies)
}

export function ChoreographyMovementItem({
  movement,
  isDragging = false,
  isEditing,
  danceStyle,
  onStartEdit,
  onEndEdit,
  onDelete,
  onDuplicate,
  onCopy,
  onColorChange,
  onPhrasesCountChange,
  onVideoChange,
  isReadOnly = false,
  currentChoreographyId,
  ownerId,
}: ChoreographyMovementItemProps) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { getFigure } = useFigures();
  const { getChoreography, followedChoreographies } = useChoreographies();
  const linkedFigure =
    movement.mentionType === 'figure' && movement.mentionId
      ? getFigure(movement.mentionId)
      : undefined;
  const linkedChoreography =
    movement.mentionType === 'choreography' && movement.mentionId
      ? (getChoreography(movement.mentionId) ??
        followedChoreographies.find((c) => c.id === movement.mentionId))
      : undefined;
  // A link shows its target's current name; the stored name is only a fallback
  const linkedName = linkedFigure?.shortTitle ?? linkedChoreography?.name;
  const displayName = linkedName ? `@${linkedName}` : movement.name;
  const phrasesCount = movement.phrasesCount ?? linkedFigure?.phrasesCount;
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showPhrasesModal, setShowPhrasesModal] = useState(false);
  const [showVideoPicker, setShowVideoPicker] = useState(false);
  const [videoDraftFigureId, setVideoDraftFigureId] = useState<string | null>(null);
  const [showVideoPlayer, setShowVideoPlayer] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showMentionModal, setShowMentionModal] = useState(false);
  const [editName, setEditName] = useState(displayName);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isSelectingSuggestion, setIsSelectingSuggestion] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  // The editor grows with its text instead of scrolling on a single line
  useLayoutEffect(() => {
    const element = inputRef.current;
    if (!isEditing || !element) return;
    element.style.height = 'auto';
    element.style.height = `${element.scrollHeight + element.offsetHeight - element.clientHeight}px`;
  }, [editName, isEditing]);

  useEffect(() => {
    if (!isEditing) {
      setEditName(displayName);
      setShowSuggestions(false);
      setSelectedIndex(-1);
    }
  }, [displayName, isEditing]);

  // Ensure "@" is present when entering edit mode for items with links
  useEffect(() => {
    if (isEditing && movement.mentionId && movement.mentionType) {
      if (!displayName.startsWith('@')) {
        setEditName(`@${displayName}`);
      }
    }
  }, [isEditing, movement.mentionId, movement.mentionType, displayName]);

  // Check if input starts with "@" to show mention modal
  useEffect(() => {
    if (isEditing && editName.trim().startsWith('@')) {
      setShowMentionModal(true);
      setShowSuggestions(false);
    } else {
      setShowMentionModal(false);
    }
  }, [editName, isEditing]);

  // Load and filter suggestions based on danceStyle and input (only if not starting with @)
  useEffect(() => {
    if (!isEditing || !danceStyle || !editName.trim() || editName.trim().startsWith('@')) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    // Capitalize first letter to match JSON keys
    const styleKey = (danceStyle.charAt(0).toUpperCase() + danceStyle.slice(1)) as
      | 'Salsa'
      | 'Bachata';

    // Select the appropriate movement list based on user's language
    const currentLanguage = (i18n.language || 'en') as keyof typeof MOVEMENT_LISTS;
    const movementList = MOVEMENT_LISTS[currentLanguage] || MOVEMENT_LISTS.en;

    const movements = movementList[styleKey] || [];

    const searchTerm = editName.trim().toLowerCase();
    const filtered = movements.filter((move) => {
      const moveLower = move.toLowerCase();
      return moveLower.includes(searchTerm) && moveLower !== searchTerm;
    });

    if (filtered.length > 0) {
      setSuggestions(filtered);
      setShowSuggestions(true);
      setSelectedIndex(-1);
    } else {
      setSuggestions([]);
      setShowSuggestions(false);
    }
  }, [editName, danceStyle, isEditing, i18n.language]);

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowMenu(false);
      }
      if (suggestionsRef.current && !suggestionsRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    };

    if (showMenu || showSuggestions) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [showMenu, showSuggestions]);

  const handleNameClick = () => {
    if (!isEditing && !isReadOnly) {
      onStartEdit();
    }
  };

  const handleNameBlur = () => {
    if (isEditing && !isSelectingSuggestion && !showMentionModal) {
      const trimmedName = editName.trim();
      if (trimmedName) {
        // Preserve mention info if it exists
        onEndEdit(trimmedName, movement.mentionId, movement.mentionType);
      } else {
        // If empty, revert to original
        setEditName(displayName);
        onEndEdit(displayName, movement.mentionId, movement.mentionType);
      }
    }
  };

  const handleNameKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (showSuggestions && selectedIndex >= 0 && suggestions[selectedIndex]) {
        // Select suggestion
        const selectedSuggestion = suggestions[selectedIndex];
        setIsSelectingSuggestion(true);
        setEditName(selectedSuggestion);
        setShowSuggestions(false);
        setSelectedIndex(-1);
        // Use setTimeout to ensure the blur event doesn't interfere
        setTimeout(() => {
          onEndEdit(selectedSuggestion);
          setIsSelectingSuggestion(false);
        }, 0);
      } else {
        handleNameBlur();
      }
    } else if (e.key === 'Escape') {
      setEditName(displayName);
      setShowSuggestions(false);
      onEndEdit(displayName, movement.mentionId, movement.mentionType);
    } else if (e.key === 'ArrowDown' && showSuggestions && suggestions.length > 0) {
      e.preventDefault();
      setSelectedIndex((prev) => (prev < suggestions.length - 1 ? prev + 1 : prev));
    } else if (e.key === 'ArrowUp' && showSuggestions) {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : -1));
    }
  };

  const handleSuggestionClick = (suggestion: string) => {
    setIsSelectingSuggestion(true);
    setEditName(suggestion);
    setShowSuggestions(false);
    setSelectedIndex(-1);
    // Call onEndEdit directly with the suggestion, preserving mention info
    onEndEdit(suggestion, movement.mentionId, movement.mentionType);
    setIsSelectingSuggestion(false);
  };

  const handleMentionSelect = (
    mentionId: string,
    mentionType: MentionType,
    mentionName: string
  ) => {
    // Update the name to show the mention
    const newName = `@${mentionName}`;
    setEditName(newName);
    // Call onEndEdit with the mention info
    onEndEdit(newName, mentionId, mentionType);
    setShowMentionModal(false);
  };

  const handleMentionClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (movement.mentionId && movement.mentionType) {
      if (movement.mentionType === 'choreography') {
        // If we're viewing a shared choreography, include ownerId in the URL
        // so the nested choreography can also be accessed
        const url = ownerId
          ? `/choreography/${movement.mentionId}?ownerId=${ownerId}`
          : `/choreography/${movement.mentionId}`;
        navigate(url);
      } else if (movement.mentionType === 'figure') {
        navigate(`/figure/${movement.mentionId}`);
      }
    }
  };

  const handleSuggestionMouseDown = (e: React.MouseEvent, suggestion: string) => {
    // Prevent blur event by using mousedown instead of click
    e.preventDefault();
    handleSuggestionClick(suggestion);
  };

  const handleDelete = () => {
    setShowDeleteModal(false);
    setShowMenu(false);
    onDelete();
  };

  const handleDuplicate = () => {
    setShowMenu(false);
    onDuplicate();
  };

  const handleCopy = () => {
    setShowMenu(false);
    if (onCopy) {
      onCopy();
    }
  };

  const handleChangeColor = async () => {
    setShowMenu(false);
    try {
      await changeMovementColor(movement.id);
      // Notify parent to force re-render
      if (onColorChange) {
        onColorChange();
      } else {
        // Fallback: reload if no callback provided
        window.location.reload();
      }
    } catch (error) {
      console.error('Error changing color:', error);
    }
  };

  const hasMention = Boolean(movement.mentionId && movement.mentionType);

  const handleVideoClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setShowVideoPlayer(true);
  };

  const handleOpenVideoModal = () => {
    setShowMenu(false);
    if (movement.video) {
      setVideoDraftFigureId(movement.video.figureId);
    } else {
      setShowVideoPicker(true);
    }
  };

  const handleChangeVideoFigure = () => {
    setVideoDraftFigureId(null);
    setShowVideoPicker(true);
  };

  const handleOpenPhrasesModal = () => {
    setShowMenu(false);
    setShowPhrasesModal(true);
  };

  return (
    <>
      <div className={`flex items-center gap-3 ${isDragging ? 'opacity-50' : ''}`}>
        {/* Name (editable on click) */}
        {isEditing ? (
          <div className="relative flex-1">
            <Textarea
              ref={inputRef}
              rows={1}
              value={editName}
              // Names stay on one logical line, even when pasted with line breaks
              onChange={(e) => setEditName(e.target.value.replace(/[\r\n]+/g, ' '))}
              onBlur={(e) => {
                // Only handle blur if we're not selecting a suggestion
                // and the blur is not going to the suggestions dropdown
                if (!isSelectingSuggestion) {
                  const relatedTarget = e.relatedTarget as HTMLElement;
                  if (!suggestionsRef.current?.contains(relatedTarget)) {
                    handleNameBlur();
                  }
                }
              }}
              onKeyDown={handleNameKeyDown}
              placeholder={t('choreographies.movements.namePlaceholder')}
              className="min-h-10 w-full resize-none overflow-hidden"
            />
            {/* Suggestions dropdown */}
            {showSuggestions && suggestions.length > 0 && (
              <div
                ref={suggestionsRef}
                className="absolute left-0 right-0 top-full z-20 mt-1 max-h-48 overflow-auto rounded-lg border bg-background shadow-lg"
              >
                {suggestions.map((suggestion, index) => (
                  <button
                    key={suggestion}
                    type="button"
                    onMouseDown={(e) => handleSuggestionMouseDown(e, suggestion)}
                    className={`w-full px-3 py-2 text-left text-sm transition-colors hover:bg-muted ${
                      index === selectedIndex ? 'bg-muted' : ''
                    }`}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div
            onClick={handleNameClick}
            className={`-mx-2 -my-1 flex min-h-[32px] min-w-0 flex-1 items-start rounded px-2 py-1 ${
              isReadOnly ? '' : 'cursor-text hover:bg-muted/50'
            }`}
          >
            {displayName ? (
              <span className="min-w-0 break-words">
                {movement.mentionId && movement.mentionType ? (
                  <span
                    onClick={handleMentionClick}
                    className="cursor-pointer text-primary hover:underline"
                  >
                    {displayName.startsWith('@') ? displayName : `@${displayName}`}
                  </span>
                ) : movement.video ? (
                  <span
                    onClick={handleVideoClick}
                    className="cursor-pointer text-primary hover:underline"
                  >
                    <PlayCircle className="mr-1 inline h-4 w-4 align-text-bottom" />
                    {movement.name}
                  </span>
                ) : (
                  movement.name
                )}
              </span>
            ) : (
              <span className="flex items-center text-muted-foreground">
                {t('choreographies.movements.namePlaceholder')}
              </span>
            )}
          </div>
        )}

        {/* Phrases Count */}
        {phrasesCount !== undefined && <PhrasesCountBadge count={phrasesCount} />}

        {/* Menu Button */}
        {!isReadOnly && (
          <div className="relative" ref={menuRef}>
            <button
              onClick={() => setShowMenu(!showMenu)}
              className="rounded-full p-1.5 transition-colors hover:bg-muted"
              aria-label={t('choreographies.movements.menu')}
            >
              <MoreVertical className="h-5 w-5 text-muted-foreground" />
            </button>

            {/* Menu Dropdown */}
            {showMenu && (
              <div className="absolute right-0 top-full z-10 mt-1 min-w-[200px] rounded-lg border bg-background shadow-lg">
                {onCopy && (
                  <button
                    onClick={handleCopy}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-muted"
                  >
                    <Clipboard className="h-4 w-4" />
                    {t('choreographies.movements.copy')}
                  </button>
                )}
                <button
                  onClick={handleDuplicate}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-muted"
                >
                  <Copy className="h-4 w-4" />
                  {t('choreographies.movements.duplicate')}
                </button>
                <button
                  onClick={handleChangeColor}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-muted"
                >
                  <Palette className="h-4 w-4" />
                  {t('choreographies.movements.changeColor')}
                </button>
                {onPhrasesCountChange && (
                  <button
                    onClick={handleOpenPhrasesModal}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-muted"
                  >
                    <Clock className="h-4 w-4" />
                    {t('choreographies.movements.phrasesCount')}
                  </button>
                )}
                {onVideoChange && !hasMention && (
                  <button
                    onClick={handleOpenVideoModal}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-muted"
                  >
                    <Video className="h-4 w-4" />
                    {movement.video
                      ? t('choreographies.movements.editVideo')
                      : t('choreographies.movements.linkVideo')}
                  </button>
                )}
                <button
                  onClick={() => {
                    setShowMenu(false);
                    setShowDeleteModal(true);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-destructive transition-colors hover:bg-destructive/10"
                >
                  <Trash2 className="h-4 w-4" />
                  {t('choreographies.movements.delete')}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        open={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        title={t('choreographies.movements.deleteTitle')}
        message={t('choreographies.movements.deleteMessage')}
        confirmLabel={t('choreographies.movements.deleteConfirm')}
        cancelLabel={t('common.cancel')}
        onConfirm={handleDelete}
        destructive={true}
      />

      {/* Phrases Count Modal */}
      {onPhrasesCountChange && (
        <PhrasesCountModal
          open={showPhrasesModal}
          onClose={() => setShowPhrasesModal(false)}
          value={movement.phrasesCount}
          figurePhrasesCount={linkedFigure?.phrasesCount}
          onSave={onPhrasesCountChange}
        />
      )}

      {/* Video Link Modals: pick a figure, then set the excerpt */}
      {onVideoChange && (
        <>
          <MentionSuggestionsModal
            open={showVideoPicker}
            onClose={() => setShowVideoPicker(false)}
            onSelect={(figureId) => setVideoDraftFigureId(figureId)}
            figuresOnly
            danceStyle={danceStyle}
            title={t('choreographies.movements.linkVideo')}
          />
          {videoDraftFigureId && (
            <MovementVideoModal
              open
              onClose={() => setVideoDraftFigureId(null)}
              figureId={videoDraftFigureId}
              video={movement.video}
              onChangeFigure={handleChangeVideoFigure}
              onSave={onVideoChange}
            />
          )}
        </>
      )}
      {movement.video && (
        <MovementVideoPlayerModal
          open={showVideoPlayer}
          onClose={() => setShowVideoPlayer(false)}
          title={movement.name}
          video={movement.video}
        />
      )}

      {/* Mention Suggestions Modal */}
      <MentionSuggestionsModal
        open={showMentionModal}
        onClose={() => {
          setShowMentionModal(false);
          // Remove @ from input if modal is closed without selection
          if (editName.trim().startsWith('@') && editName.trim().length === 1) {
            setEditName('');
          }
        }}
        onSelect={handleMentionSelect}
        searchQuery={editName.trim().startsWith('@') ? editName.trim().slice(1) : ''}
        currentChoreographyId={currentChoreographyId}
        danceStyle={danceStyle}
      />
    </>
  );
}
