"use client"

import { Camera, ImageOff, Loader2, RotateCcw } from "lucide-react"
import { useRef, useState } from "react"
import { useAction } from "@/components/use-action"
import { UserAvatar } from "@/components/user-avatar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { DEMO_HELPER } from "@/features/demo/service"
import { setAvatarSource, updateNickname } from "../actions"
import {
  checkPickedPhoto,
  NICKNAME_MAX,
  NICKNAME_TOO_LONG,
  PHOTO_PICK_TYPES,
  PROFILE_HELPER,
  type ProfileView,
  visibleLength,
} from "../service"
import { AvatarCrop } from "./avatar-crop"

export function ProfileForm(props: {
  googleName: string
  nickname: string | null
  displayName: string
  avatar: string | null
  email: string
  isDemo: boolean
  view: ProfileView
}) {
  const { run, pending } = useAction()
  const [nickname, setNickname] = useState(props.nickname ?? "")
  const [saved, setSaved] = useState(props.nickname ?? "")
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [pickId, setPickId] = useState(0)
  const [busy, setBusy] = useState<"google" | "none" | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const disabled = props.isDemo

  const length = visibleLength(nickname.trim())
  const tooLong = length > NICKNAME_MAX
  const changed = nickname.trim() !== saved.trim()

  function pick(f: File | undefined) {
    setPhotoError(null)
    if (inputRef.current) inputRef.current.value = ""
    if (!f) return
    const err = checkPickedPhoto(f)
    if (err) setPhotoError(err)
    else {
      setPickId((n) => n + 1)
      setFile(f)
    }
  }

  function source(s: "google" | "none") {
    setBusy(s)
    run(() => setAvatarSource({ source: s }), {
      success: s === "google" ? "Using your Google photo" : "Photo removed",
    }).finally(() => setBusy(null))
  }

  function save(e: React.FormEvent) {
    e.preventDefault()
    if (tooLong || !changed) return
    const value = nickname
    run(() => updateNickname({ nickname: value }), {
      success: value.trim() ? "Nickname saved" : "Nickname cleared",
      onSuccess: () => {
        const clean = value.replace(/\s+/g, " ").trim()
        setNickname(clean)
        setSaved(clean)
      },
    })
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <UserAvatar
          name={props.displayName}
          image={props.avatar}
          className="size-24 text-2xl [&_[data-slot=avatar-fallback]]:text-2xl"
        />
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <input
              ref={inputRef}
              type="file"
              accept={PHOTO_PICK_TYPES.join(",")}
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(e) => pick(e.target.files?.[0])}
            />
            <Button variant="outline" disabled={disabled} onClick={() => inputRef.current?.click()}>
              <Camera className="size-4" aria-hidden /> {props.view.changeLabel}
            </Button>
            {props.view.showUseGoogle ? (
              <Button
                variant="outline"
                disabled={disabled || busy !== null}
                onClick={() => source("google")}
              >
                {busy === "google" ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <RotateCcw className="size-4" aria-hidden />
                )}
                Use Google photo
              </Button>
            ) : null}
            {props.view.showRemove ? (
              <Button
                variant="ghost"
                disabled={disabled || busy !== null}
                onClick={() => source("none")}
              >
                {busy === "none" ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <ImageOff className="size-4" aria-hidden />
                )}
                Remove photo
              </Button>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">JPG, PNG or WebP, up to 5 MB.</p>
          {photoError ? (
            <p role="alert" className="text-sm text-destructive">
              {photoError}
            </p>
          ) : null}
        </div>
      </div>

      <form onSubmit={save} className="flex flex-col gap-2">
        <Label htmlFor="nickname">Nickname</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="nickname"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder={props.googleName}
            autoComplete="nickname"
            disabled={disabled}
            aria-invalid={tooLong || undefined}
            aria-describedby="nickname-help"
            className="min-w-0 sm:flex-1"
          />
          <Button type="submit" disabled={disabled || pending || tooLong || !changed}>
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            Save
          </Button>
        </div>
        <div id="nickname-help" className="flex items-start justify-between gap-3 text-xs">
          <span className={tooLong ? "text-destructive" : "text-muted-foreground"}>
            {disabled ? DEMO_HELPER : tooLong ? NICKNAME_TOO_LONG : PROFILE_HELPER}
          </span>
          <span
            className={`tabular shrink-0 ${tooLong ? "text-destructive" : "text-muted-foreground"}`}
          >
            {length}/{NICKNAME_MAX}
          </span>
        </div>
      </form>

      <div className="flex min-w-0 flex-col gap-0.5 text-sm">
        <span className="text-muted-foreground">Email</span>
        <span className="truncate" title={props.isDemo ? "" : props.email}>
          {props.isDemo ? "Shared demo account" : props.email}
        </span>
      </div>

      <AvatarCrop key={pickId} file={file} onClose={() => setFile(null)} />
    </div>
  )
}
