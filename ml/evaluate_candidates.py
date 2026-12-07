import sys
sys.path.insert(0, str(__import__('pathlib').Path(__file__).resolve().parent))
from train_routing import *
from sklearn.svm import SVC, LinearSVC
from sklearn.pipeline import make_pipeline
from sklearn.pipeline import FeatureUnion
from sklearn.model_selection import cross_val_predict
parser = argparse.ArgumentParser(description='Compare generalization candidates without modifying the deployed model.')
parser.add_argument('archive', type=Path)
parser.add_argument('--output', type=Path, default=ROOT / 'outputs/generalization-experiments.json')
args = parser.parse_args()
counts, dated = load_examples(args.archive)
examples=sorted(counts)
texts, labels=map(np.array,zip(*examples))
splits=list(StratifiedGroupKFold(n_splits=5,shuffle=True,random_state=42).split(texts,labels,texts))
results=[]
for analyzer in ['char_wb','word','combined']:
 for method in ['linear','rbf']:
  for c in [1,10]:
   word=TfidfVectorizer(ngram_range=(1,2),sublinear_tf=True)
   char=TfidfVectorizer(analyzer='char_wb',ngram_range=(3,5),sublinear_tf=True)
   vector=char if analyzer=='char_wb' else word if analyzer=='word' else FeatureUnion([('word',word),('char',char)])
   estimator=LinearSVC(C=c) if method=='linear' else SVC(C=c,kernel='rbf')
   pipeline=make_pipeline(vector,estimator)
   predictions=cross_val_predict(pipeline,texts,labels,cv=splits)
   result={'features':analyzer,'method':method,'C':c,**score(labels,predictions)}
   results.append(result)
   print(json.dumps(result),flush=True)
args.output.parent.mkdir(parents=True, exist_ok=True)
args.output.write_text(json.dumps(results,indent=2))
