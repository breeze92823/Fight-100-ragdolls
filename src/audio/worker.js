import { make, stem } from './synth.js'
self.onmessage = ({ data }) => {
  const x = data.track ? stem(data.track, data.part) : make(data.name)
  self.postMessage({ ...data, x }, [x.buffer])
}
