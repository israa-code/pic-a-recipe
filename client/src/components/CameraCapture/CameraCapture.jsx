import { useEffect, useRef, useState } from 'react';

const describeError = (error) => {
  switch (error?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Camera permission was blocked. Allow camera access in your browser settings, then try again.';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'No camera was found on this device.';
    case 'NotReadableError':
    case 'TrackStartError':
      return 'The camera is being used by another app. Close it and try again.';
    default:
      return 'Could not start the camera.';
  }
};

const CameraCapture = ({setImgUrl}) => {
  const videoRef = useRef(null);

  const [startupError, setStartupError] = useState(''); // Camera couldn't start; disables Capture
  const [captureError, setCaptureError] = useState(''); // One capture failed; camera still works
  const [starting, setStarting] = useState(true);
  const [shot, setShot] = useState(null);
  const [facingMode, setFacingMode] = useState('environment');
  const [canFlip, setCanFlip] = useState(false);

  // Starts the camera in live mode, stops it in review mode
  useEffect(() => {
    if (shot) {
      // Review mode: don't start the camera. The previous run's cleanup already stopped it.
      // This run owns the photo's URL, so it frees it when we retake or unmount.
      return () => URL.revokeObjectURL(shot.url);
    }

    let stream;
    // Ignore results that arrive after cleanup
    let cancelled = false;

    const start = async () => {
      // No camera API available (e.g. page served over http); show a message and stop
      if (!navigator.mediaDevices?.getUserMedia) {
        setStartupError('Camera access needs a secure (https) connection and a supported browser. Try Chrome or Safari.');
        setStarting(false);
        return;
      }

      setStarting(true);
      setStartupError('');

      try {
        let s;
        try {
          s = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: facingMode } }
          });
        } catch (err) {
          // Some browsers throw OverconstrainedError anyway; retry with any camera
          if (err.name !== 'OverconstrainedError') throw err;
          s = await navigator.mediaDevices.getUserMedia({ video: true });
        }
        // Cleanup already ran before stream arrived, so stop the tracks 
        if (cancelled) {
          s.getTracks().forEach((track) => track.stop());
          return;
        }
        // Saved outside this try block so the cleanup function can stop it
        stream = s;
        videoRef.current.srcObject = s;

        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          if (!cancelled) {
            setCanFlip(devices.filter((d) => d.kind === 'videoinput').length > 1);
          }
        } catch (err) {
          // Flip is optional, so a failure here shouldn't break the camera
          console.warn('Flip unavailable, could not list cameras:', err.name, err.message);
        }
      } catch (err) {
        console.error('Camera error:', err.name, err.message);
        if (!cancelled) setStartupError(describeError(err));
      } finally {
        if (!cancelled) setStarting(false);
      }
    };

    start();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [facingMode, shot]); // re-runs when the camera is flipped or a photo is taken/retaken

  const handleCapture = () => {
    const video = videoRef.current;
    // video.videoWidth is 0 until the first frame arrives; capturing gives an empty image
    if (!video || !video.videoWidth) return;

    setCaptureError('');

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setCaptureError('Could not capture the photo. Please try again.');
          return;
        }
        const url = URL.createObjectURL(blob);
        setShot({ blob, url });
      },
      'image/jpeg',
      0.85);
  };

  const handleFlip = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  const handleRetake = () => setShot(null);

  const handleUse = () => {
    const file = new File([shot.blob], `photo-${Date.now()}.jpg`, { type: 'image/jpeg' });
    // TEMPORARY LEAK: the parent should receive the File and create/revoke its own URL.
    setImgUrl(URL.createObjectURL(file));
  };

  return (
    <div>
      {shot ? (
        <>
          <img src={shot.url} alt='Captured preview' />
          <button type='button' onClick={handleRetake}>Retake</button>
          <button type='button' onClick={handleUse}>Use</button>
        </>
      ) : (
        <>
          <video ref={videoRef} autoPlay playsInline muted
                  style={{ transform: facingMode === 'user' ? 'scaleX(-1)' : undefined }} />
          {starting && !startupError && <p>Starting Camera...</p>}
          <button type='button' onClick={handleCapture} disabled={starting || !!startupError}>
            Capture
          </button>
          {canFlip && <button type='button' onClick={handleFlip} disabled={starting}>Flip</button>}
          {startupError && <p role='alert'>{startupError}</p>}
          {captureError && <p role='alert'>{captureError}</p>}
        </>
      )}
    </div>
  );
};

export default CameraCapture;
