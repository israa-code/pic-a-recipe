import { useEffect, useRef, useState} from 'react';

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
      return 'Could not start the camera.'
  }
};

const CameraCapture = ({setImgUrl}) => {
  const videoRef = useRef(null);

  const [error, setError] = useState('');
  const [starting, setStarting] = useState(true); 
  const [shot, setShot] = useState(null);

  useEffect(() => {
    let stream;
    //ignore results that arrive after cleanup
    let cancelled = false;

    const start = async () => {
      //insecure context, exiting early, avoid registering the camera
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Try opening this page in Chrome or Safari.');
        setStarting(false);
        return; 
      }

      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' } 
        });

        //cleanup already ran before stream arrived, so stop the tracks  
        if (cancelled) { 
          s.getTracks().forEach((track) => track.stop());
          return;
        }

          stream = s;
          videoRef.current.srcObject = s;
        } catch (error) {
          console.error('Camera error:', error.name, error.message);
          if (!cancelled) setError(describeError(error));
        } finally {
          if (!cancelled) setStarting(false);
        }
    }

    start();
    
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    return () => {
      if (shot) URL.revokeObjectURL(shot.url);
    };
  }, [shot]);

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError('Could not capture the photo. Please try again.');
          return;
        }
        const url = URL.createObjectURL(blob);
        setShot({blob, url});
        setImgUrl(url);
      }
      ,
      'image/jpeg',
      0.85);
  }

    return (
      <div>
        <video ref={videoRef} autoPlay playsInline muted />
        {starting && !error && <p>Starting Camera...</p>}
        {error && <p role='alert'>{error}</p>}

        <button type='button' onClick={handleCapture} disabled={starting || !!error}>
          Capture
        </button>
      </div>
  );
};

export default CameraCapture;
